import io
from pathlib import Path
from runpy import run_path
import unittest

import numpy as np

tool = run_path(str(Path(__file__).with_name("svg-to-fourier.py")))
coefficients = tool["coefficients"]
synthesize = tool["synthesize"]
read_svg = tool["read_svg"]
sample_paths = tool["sample_paths"]


class FourierTests(unittest.TestCase):
    def setUp(self):
        self.t = np.arange(1024) / 1024

    def test_circle_has_one_rotating_vector_and_one_offset(self):
        original = 4 + 7j + 3 * np.exp(2j * np.pi * self.t)
        terms = coefficients(original, 5)
        self.assertAlmostEqual(terms[0], 4 + 7j)
        self.assertAlmostEqual(terms[1], 3)
        self.assertEqual([k for k, c in terms.items() if k and abs(c) > 1e-10], [1])
        np.testing.assert_allclose(synthesize(terms, self.t), original, atol=1e-12)

    def test_ellipse_uses_both_directions(self):
        original = 5 * np.cos(2 * np.pi * self.t) + 2j * np.sin(2 * np.pi * self.t)
        terms = coefficients(original, 1)
        self.assertAlmostEqual(terms[-1], 1.5)
        self.assertAlmostEqual(terms[1], 3.5)
        np.testing.assert_allclose(synthesize(terms, self.t), original, atol=1e-12)

    def test_svg_transforms_local_references_and_pen_up(self):
        svg = b"""<svg xmlns="http://www.w3.org/2000/svg"
                xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-3, -5, 60, 40">
            <defs><path id="basic" d="M0 0 L2 0 L2 1 L0 1 Z M0 0 L1 0 L1 .5 L0 .5 Z"/>
              <g id="pair" transform="translate(1, 0)"><use href="#basic"/></g></defs>
            <g transform="translate(10,20) scale(2)">
              <g transform="matrix(1 0 0 1 0 1) rotate(90)">
                <use xlink:href="#pair" x="2" y="3"/>
              </g>
            </g>
            <path d="M20 5 L24 5 m0 0 l2 0"/>
        </svg>"""
        viewbox, paths = read_svg(io.BytesIO(svg))
        self.assertEqual(viewbox, [-3, -5, 60, 40])
        contours = list(sample_paths(paths, 1024))
        self.assertEqual([c.closed for c in contours], [True, True, False, False])
        self.assertAlmostEqual(contours[0].samples[0], 4 + 28j)
        self.assertAlmostEqual(contours[1].samples[0], 4 + 28j)
        self.assertAlmostEqual(contours[2].samples[0], 20 + 5j)
        self.assertAlmostEqual(contours[2].samples[512], 24 + 5j)
        self.assertAlmostEqual(contours[3].samples[0], 24 + 5j)
        self.assertAlmostEqual(contours[3].samples[512], 26 + 5j)
        a, b = contours[0].samples, contours[-1].samples
        self.assertGreater(b.real.min() - a.real.max(), 18)

    def test_nested_orders_preserve_centroid_and_decrease_error(self):
        _, paths = read_svg(io.BytesIO(b'<svg viewBox="0 0 30 20">'
            b'<path d="M2 1 H7 V7 H2 Z M18 4 H22 V10 H18 Z"/></svg>'))
        for contour in sample_paths(paths, 2048):
            t = np.arange(len(contour.samples)) / len(contour.samples)
            errors = []
            for k in [1, 2, 5, 10, 20, 40, 75, 120]:
                terms = coefficients(contour.samples, k)
                reconstructed = synthesize(terms, t)
                self.assertAlmostEqual(np.mean(reconstructed), np.mean(contour.samples))
                self.assertEqual(len(terms), 2 * k + 1)
                errors.append(np.sqrt(np.mean(np.abs(contour.samples - reconstructed) ** 2)))
            # Adding an order known to vanish by symmetry cannot lower the error.
            self.assertTrue(all(a + 1e-12 >= b for a, b in zip(errors, errors[1:])))
            self.assertLess(errors[-1], errors[0] / 100)


if __name__ == "__main__":
    unittest.main()
