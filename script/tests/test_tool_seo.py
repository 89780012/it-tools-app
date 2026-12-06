import importlib.util
from copy import deepcopy
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('tool_seo', Path(__file__).resolve().parents[1] / 'check-tool-seo.py')
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)


class SeoChecks(unittest.TestCase):
    def setUp(self):
        self.info = {'name': 'Demo tool', 'meta': {'title': 'Demo SEO', 'description': 'Useful description', 'keywords': 'demo, tool'}}
        self.help_text = {
            'introduction-heading': ['Tool Introduction'], 'usage-heading': ['How to Use'],
            'faq-heading': ['Frequently Asked Questions'], 'introduction': ['Inspect local sample data.'],
            'step': ['Paste a row.', 'Select Inspect.'],
            'question': ['What can I paste?', 'What is retained?'],
            'answer': ['Use a CSV row.', 'Blank fields are kept.'],
        }
        self.info.update({
            'introduction': self.help_text['introduction'][0], 'usage': self.help_text['step'],
            'faq': [dict(question=q, answer=a) for q, a in zip(self.help_text['question'], self.help_text['answer'])],
        })
        self.seo = dict(tool_introduction='Tool Introduction', tool_usage='How to Use', frequently_asked_questions='Frequently Asked Questions')
        self.locales = ['en', 'zh', 'es', 'de', 'fr', 'it', 'pt', 'ru', 'ja', 'ko', 'ar', 'hi']
        alternate = ''.join(f'<link rel="alternate" hreflang="{locale}" href="https://www.toolkitpub.com{("/" + locale) if locale != "en" else ""}/tools/demo">' for locale in self.locales)
        self.html = '<html lang="en"><head><title>Demo SEO - IT Tools Collection</title><link rel="canonical" href="https://www.toolkitpub.com/tools/demo">' + alternate + '<meta name="description" content="Useful description"><meta name="keywords" content="demo, tool"><meta property="og:title" content="Demo SEO"><meta property="og:description" content="Useful description"><meta name="twitter:title" content="Demo SEO"><meta name="twitter:description" content="Useful description"></head><body><h1>Demo tool</h1></body></html>'
        body = ''.join(f'<p data-tool-help="{field}">{item}</p>' for field, items in self.help_text.items() for item in items)
        self.html = self.html.replace('</body>', body + '</body>')

    def verify(self, html):
        check = checker.check_help(self.info, self.seo, 'en', 'demo', {'seo': self.seo, 'tools': {'demo': self.info}})
        self.assertEqual(check, self.help_text)
        checker.check_page(html, 'en', 'demo', self.info, self.locales, check)

    def test_complete_output_passes(self):
        self.verify(self.html)

    def test_homepage_requires_all_locales_plus_x_default(self):
        html = self.html.replace('/tools/demo', '').replace('Demo SEO - IT Tools Collection', 'Demo SEO')
        html = html.replace('</head>', '<link rel="alternate" hreflang="x-default" href="https://www.toolkitpub.com"></head>')
        messages = {'homeSeo': self.info['meta']}
        checker.check_homepage(html, 'en', messages, messages, self.locales)
        with self.assertRaisesRegex(ValueError, 'hreflang'):
            checker.check_homepage(html.replace('hreflang="x-default"', 'hreflang="en"'), 'en', messages, messages, self.locales)

    def test_missing_or_incorrect_localized_metadata_is_rejected(self):
        for html in [self.html.replace('lang="en"', 'lang="zh"'), self.html.replace('<h1>Demo tool</h1>', ''), self.html.replace('<title>Demo SEO', '<title>Wrong'), self.html.replace('content="Useful description"', 'content=""'), self.html.replace('hreflang="ar"', 'hreflang="en"')]:
            with self.subTest(html=html[-80:]), self.assertRaises(ValueError):
                self.verify(html)

    def test_duplicate_canonical_noindex_and_incomplete_ssr_are_rejected(self):
        for extra in ['<link rel="canonical" href="https://www.toolkitpub.com/tools/demo">', '<meta name="robots" content="noindex, follow">', 'The server did not finish this Suspense boundary']:
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                self.verify(self.html + extra)

    def test_missing_or_untranslated_rendered_help_is_rejected(self):
        for before, after in [('data-tool-help="step"', ''), ('Tool Introduction', 'seo.tool_introduction'),
                              ('How to Use', 'English fallback'), ('Use a CSV row.', '')]:
            with self.subTest(before=before), self.assertRaises(ValueError):
                self.verify(self.html.replace(before, after))

    def test_an_english_answer_in_another_locale_is_rejected(self):
        english = {'seo': self.seo, 'tools': {'demo': self.info}}
        localized = deepcopy(self.info)
        localized['introduction'] = '检查示例数据。'
        localized['usage'] = ['粘贴一行数据。', '点击检查。']
        localized['faq'][0]['question'] = '可以粘贴什么？'
        headings = dict(tool_introduction='工具介绍', tool_usage='使用说明', frequently_asked_questions='常见问题')
        with self.assertRaisesRegex(ValueError, r'faq\[0\].answer 仍为英文副本'):
            checker.check_help(localized, headings, 'zh', 'demo', english)


if __name__ == '__main__':
    unittest.main()
