import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('tool_seo', Path(__file__).resolve().parents[1] / 'check-tool-seo.py')
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)


class SeoChecks(unittest.TestCase):
    def setUp(self):
        self.info = {'name': 'Demo tool', 'meta': {'title': 'Demo SEO', 'description': 'Useful description', 'keywords': 'demo, tool'}}
        self.locales = ['en', 'zh', 'es', 'de', 'fr', 'it', 'pt', 'ru', 'ja', 'ko', 'ar', 'hi']
        alternate = ''.join(f'<link rel="alternate" hreflang="{locale}" href="https://www.toolkitpub.com{("/" + locale) if locale != "en" else ""}/tools/demo">' for locale in self.locales)
        self.html = '<html lang="en"><head><title>Demo SEO - IT Tools Collection</title><link rel="canonical" href="https://www.toolkitpub.com/tools/demo">' + alternate + '<meta name="description" content="Useful description"><meta name="keywords" content="demo, tool"><meta property="og:title" content="Demo SEO"><meta property="og:description" content="Useful description"><meta name="twitter:title" content="Demo SEO"><meta name="twitter:description" content="Useful description"></head><body><h1>Demo tool</h1></body></html>'

    def verify(self, html):
        checker.check_page(html, 'en', 'demo', self.info, self.locales)

    def test_complete_output_passes(self):
        self.verify(self.html)

    def test_missing_or_incorrect_localized_metadata_is_rejected(self):
        for html in [self.html.replace('lang="en"', 'lang="zh"'), self.html.replace('<h1>Demo tool</h1>', ''), self.html.replace('<title>Demo SEO', '<title>Wrong'), self.html.replace('content="Useful description"', 'content=""'), self.html.replace('hreflang="ar"', 'hreflang="en"')]:
            with self.subTest(html=html[-80:]), self.assertRaises(ValueError):
                self.verify(html)

    def test_duplicate_canonical_noindex_and_incomplete_ssr_are_rejected(self):
        for extra in ['<link rel="canonical" href="https://www.toolkitpub.com/tools/demo">', '<meta name="robots" content="noindex, follow">', 'The server did not finish this Suspense boundary']:
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                self.verify(self.html + extra)


if __name__ == '__main__':
    unittest.main()
