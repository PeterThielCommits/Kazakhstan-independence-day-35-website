import json
import unittest
from pathlib import Path
from build import offline_index


class Packages(unittest.TestCase):
    def test_release(self):
        source = Path('offline-index.js').read_text()
        catalogue = json.loads(source.split('const packages = ', 1)[1].rstrip(';\n'))
        files = [name for group in catalogue.values() for name, _, _ in group]
        self.assertEqual(len(files), len(set(files)))
        self.assertEqual(source, offline_index(set(files)))
        self.assertTrue(set(files) >= {'index.html', 'ru.html', 'en.html', 'manifest.webmanifest'})
        self.assertFalse(any('room' in name or '.private' in name for name in files))
        for entry in Path('js').glob('*.js'):
            self.assertIn(entry.as_posix(), files)

    def test_scope(self):
        manifest = json.loads(Path('manifest.webmanifest').read_text())
        self.assertEqual(manifest['scope'], './')
        self.assertEqual(manifest['start_url'], './index.html')
        for icon in manifest['icons']:
            content = Path(icon['src']).read_bytes()
            self.assertEqual(content[:8], b'\x89PNG\r\n\x1a\n')
            self.assertEqual(icon['sizes'], 'x'.join(str(int.from_bytes(content[i:i+4], 'big'))
                                                     for i in (16,20)))
