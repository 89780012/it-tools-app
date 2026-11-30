#!/usr/bin/env python3
"""Check actual generated HTML and localized catalog metadata before publishing a new tool."""
import argparse
from collections import Counter, defaultdict
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ORIGIN = 'https://www.toolkitpub.com'


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.lang = None
        self.direction = None
        self.links = []
        self.metas = []
        self.title = ''
        self.headings = []
        self.help_text = defaultdict(list)
        self.capture = None
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'html':
            self.lang, self.direction = attrs.get('lang'), attrs.get('dir', 'ltr')
        if tag == 'link':
            self.links.append(attrs)
        if tag == 'meta':
            self.metas.append(attrs)
        if tag in ('title', 'h1'):
            self.capture = (tag, None)
            if tag == 'h1':
                self.headings.append('')
        if section := attrs.get('data-tool-help'):
            self.capture = (tag, section)
            self.help_text[section].append('')

    def handle_endtag(self, tag):
        if self.capture and tag == self.capture[0]:
            self.capture = None

    def handle_data(self, data):
        if not self.capture:
            return
        tag, section = self.capture
        if section:
            self.help_text[section][-1] += data
        elif tag == 'title':
            self.title += data
        elif tag == 'h1':
            self.headings[-1] += data


def require(condition, message):
    if not condition:
        raise ValueError(message)


def valid_text(value, tool_id):
    return isinstance(value, str) and bool(value.strip()) and not value.strip().startswith(f'tools.{tool_id}.')


def check_help(info, headings, locale, tool_id, english):
    def verify_text(field, text, english_text):
        require(valid_text(text, tool_id), f'{locale}/{tool_id}: 缺少有效正文 {field}')
        if locale != 'en':
            require(text.strip() != (english_text or '').strip(), f'{locale}/{tool_id}: {field} 仍为英文副本')

    sections = {
        'introduction-heading': 'tool_introduction',
        'usage-heading': 'tool_usage',
        'faq-heading': 'frequently_asked_questions',
    }
    for key in sections.values():
        require(headings.get(key) != f'seo.{key}', f'{locale}/{tool_id}: 缺少正文标题 seo.{key}')
        verify_text(f'seo.{key}', headings.get(key), english['seo'].get(key))
    expected = {block: [headings[key]] for block, key in sections.items()}
    english_info = english['tools'][tool_id]
    verify_text('introduction', info.get('introduction'), english_info.get('introduction'))
    expected['introduction'] = [info['introduction']]
    usage = info.get('usage')
    require(isinstance(usage, list) and usage, f'{locale}/{tool_id}: 缺少使用步骤')
    english_usage = english_info['usage']
    for index, step in enumerate(usage):
        verify_text(f'usage[{index}]', step, english_usage[index] if index < len(english_usage) else None)
    expected['step'] = usage
    faq = info.get('faq')
    require(isinstance(faq, list) and faq, f'{locale}/{tool_id}: 缺少常见问题')
    english_faq = english_info['faq']
    for index, item in enumerate(faq):
        require(isinstance(item, dict), f'{locale}/{tool_id}: FAQ 第 {index + 1} 条必须包含问题与答案')
        for field in ('question', 'answer'):
            verify_text(f'faq[{index}].{field}', item.get(field), english_faq[index].get(field) if index < len(english_faq) else None)
    expected.update({field: [item[field] for item in faq] for field in ('question', 'answer')})
    return expected


def check_page(html, locale, tool_id, info, locales, help_text):
    page = Page(html)
    url = lambda language: f'{ORIGIN}{"" if language == "en" else "/" + language}/tools/{tool_id}'
    require(page.lang == locale, f'{locale}: html lang 不正确')
    require(page.direction == ('rtl' if locale == 'ar' else 'ltr'), f'{locale}: 文字方向不正确')
    require(page.title == info['meta']['title'] + ' - IT Tools Collection', f'{locale}: SEO 标题不匹配')
    require(any(info['name'] == heading.strip() for heading in page.headings), f'{locale}: 缺少本地化预渲染 h1')
    for field, expected in help_text.items():
        actual = [part.strip() for part in page.help_text[field]]
        require(actual == [part.strip() for part in expected], f'{locale}/{tool_id}: 预渲染正文 {field} 缺失、重复或不匹配')
    canonical = [link.get('href') for link in page.links if link.get('rel') == 'canonical']
    require(canonical == [url(locale)], f'{locale}: canonical 缺失、重复或不正确')
    alternates = [link for link in page.links if link.get('rel') == 'alternate']
    require(len(alternates) == len(locales), f'{locale}: hreflang 数量不正确')
    require({link.get('hreflang'): link.get('href') for link in alternates} == {language: url(language) for language in locales}, f'{locale}: hreflang 目标不完整')
    for key in ('description', 'keywords'):
        values = [meta.get('content') for meta in page.metas if meta.get('name') == key]
        require(values == [info['meta'][key]], f'{locale}: meta {key} 缺失、重复或不匹配')
    for attribute, key, expected in [('property', 'og:title', info['meta']['title']), ('property', 'og:description', info['meta']['description']), ('name', 'twitter:title', info['meta']['title']), ('name', 'twitter:description', info['meta']['description'])]:
        values = [meta.get('content') for meta in page.metas if meta.get(attribute) == key]
        require(values == [expected], f'{locale}: {key} 不匹配')
    require(not any('noindex' in meta.get('content', '').lower() for meta in page.metas if meta.get('name') in ('robots', 'googlebot')), f'{locale}: 页面禁止索引')
    require('The server did not finish this Suspense boundary' not in html and 'Switched to client rendering' not in html, f'{locale}: 预渲染未完成')


def merge(base, extra):
    for key, value in extra.items():
        if key in ('__proto__', 'constructor', 'prototype'):
            continue
        if isinstance(value, dict):
            child = base.get(key)
            base[key] = merge(child if isinstance(child, dict) else {}, value)
        else:
            base[key] = value
    return base


def load_messages(dictionaries, locale):
    messages = json.loads((dictionaries / f'{locale}.json').read_text())
    for path in sorted(dictionaries.glob(f'*-additions/{locale}.json')):
        merge(messages, json.loads(path.read_text()))
    return messages


def check(project, tool_ids):
    config = (project / 'src/i18n/config.ts').read_text()
    locales = re.findall(r"['\"]([^'\"]+)['\"]", re.search(r'locales\s*=\s*\[([^]]+)\]', config)[1])
    require(len(locales) == 12, '语言配置必须包含完整的 12 种语言')
    dictionaries = project / 'src/i18n/messages'
    english = load_messages(dictionaries, 'en')
    for locale in ['en', *(language for language in locales if language != 'en')]:
        messages = english if locale == 'en' else load_messages(dictionaries, locale)
        tree = ET.parse(project / f'dist/sitemap-{locale}.xml')
        urls = Counter(node.text for node in tree.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc'))
        for tool_id in tool_ids:
            info = messages.get('tools', {}).get(tool_id, {})
            english_info = english.get('tools', {}).get(tool_id, {})
            for key, value in [('name', info.get('name')), ('description', info.get('description')), *[(f'meta.{key}', info.get('meta', {}).get(key)) for key in ('title', 'description', 'keywords')]]:
                require(valid_text(value, tool_id), f'{locale}/{tool_id}: 工具翻译缺少 {key}')
            if locale != 'en':
                require(info['description'] != english_info.get('description'), f'{locale}/{tool_id}: 工具描述仍为英文副本')
                require(info['meta']['description'] != english_info.get('meta', {}).get('description'), f'{locale}/{tool_id}: SEO 描述仍为英文副本')
            help_text = check_help(info, messages.get('seo', {}), locale, tool_id, english)
            route = f'{"" if locale == "en" else "/" + locale}/tools/{tool_id}'
            check_page((project / f'dist{route}/index.html').read_text(), locale, tool_id, info, locales, help_text)
            require(urls[ORIGIN + route] == 1, f'{locale}/{tool_id}: sitemap 缺少工具 URL 或有重复')
    print(f'{len(tool_ids)} 个工具的 12 语言预渲染正文、元数据、可索引性及 sitemap 检查通过。')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('tool_ids', nargs='+', metavar='tool_id')
    parser.add_argument('--project-dir', type=Path, default=Path.cwd())
    args = parser.parse_args()
    check(args.project_dir, args.tool_ids)
