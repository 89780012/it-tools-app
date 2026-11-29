#!/usr/bin/env python3
"""Check actual generated HTML and localized catalog metadata before publishing a new tool."""
import argparse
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
            self.capture = tag
            if tag == 'h1':
                self.headings.append('')

    def handle_endtag(self, tag):
        if tag == self.capture:
            self.capture = None

    def handle_data(self, data):
        if self.capture == 'title':
            self.title += data
        elif self.capture == 'h1':
            self.headings[-1] += data


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_page(html, locale, tool_id, info, locales):
    page = Page(html)
    url = lambda language: f'{ORIGIN}{"" if language == "en" else "/" + language}/tools/{tool_id}'
    require(page.lang == locale, f'{locale}: html lang 不正确')
    require(page.direction == ('rtl' if locale == 'ar' else 'ltr'), f'{locale}: 文字方向不正确')
    require(page.title == info['meta']['title'] + ' - IT Tools Collection', f'{locale}: SEO 标题不匹配')
    require(any(info['name'] == heading.strip() for heading in page.headings), f'{locale}: 缺少本地化预渲染 h1')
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


def check(project, tool_id):
    config = (project / 'src/i18n/config.ts').read_text()
    locales = re.findall(r"['\"]([^'\"]+)['\"]", re.search(r'locales\s*=\s*\[([^]]+)\]', config)[1])
    require(len(locales) == 12, '语言配置必须包含完整的 12 种语言')
    dictionaries = project / 'src/i18n/messages'
    english = json.loads((dictionaries / 'en.json').read_text())
    for path in sorted(dictionaries.glob('*-additions/en.json')):
        merge(english, json.loads(path.read_text()))
    english_info = english.get('tools', {}).get(tool_id, {})
    for locale in locales:
        messages = json.loads((dictionaries / f'{locale}.json').read_text())
        for path in sorted(dictionaries.glob(f'*-additions/{locale}.json')):
            merge(messages, json.loads(path.read_text()))
        info = messages.get('tools', {}).get(tool_id, {})
        for key, value in [('name', info.get('name')), ('description', info.get('description')), *[(f'meta.{key}', info.get('meta', {}).get(key)) for key in ('title', 'description', 'keywords')]]:
            require(isinstance(value, str) and value.strip() and not value.startswith(f'tools.{tool_id}.'), f'{locale}: 工具翻译缺少 {key}')
        if locale != 'en':
            require(info['description'] != english_info.get('description'), f'{locale}: 工具描述仍为英文副本')
            require(info['meta']['description'] != english_info.get('meta', {}).get('description'), f'{locale}: SEO 描述仍为英文副本')
        route = f'{"" if locale == "en" else "/" + locale}/tools/{tool_id}'
        check_page((project / f'dist{route}/index.html').read_text(), locale, tool_id, info, locales)
        tree = ET.parse(project / f'dist/sitemap-{locale}.xml')
        urls = [node.text for node in tree.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
        require(urls.count(ORIGIN + route) == 1, f'{locale}: sitemap 缺少工具 URL 或有重复')
    print(f'{tool_id}: 12 语言预渲染、标题、描述、关键词、h1、canonical、hreflang、社交元数据、索引及 sitemap 检查通过。')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('tool_id')
    parser.add_argument('--project-dir', type=Path, default=Path.cwd())
    args = parser.parse_args()
    check(args.project_dir, args.tool_id)
