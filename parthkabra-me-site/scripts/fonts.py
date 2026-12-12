# /// script
# requires-python = ">=3.10"
# dependencies = ["fonttools[woff]==4.60.1"]
# ///
"""Cuts the wordmark's font out of Allo (npm `allo-font`) into src/assets/fonts/. Run with `npm run fonts`.

The site's text is Inter (src/styles/fonts.css). Only the wordmark (src/components/wordmark.astro) is Allo, whose
variable font is 442 KB: every script it covers, and three axes (opsz 9-32, wght 100-900, ROND 0-100). So the
one cut below, "Allo Logo", keeps only the wordmark's letters, as a static instance at its exact style. Change
the wordmark's text or style and you must change this cut to match, then run `npm run fonts` and commit the
regenerated file. Upgrading `allo-font` also means running it again.
"""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SITE = Path(__file__).resolve().parent.parent
SOURCE = SITE / "node_modules/allo-font/fonts/webfonts"
OUT = SITE / "src/assets/fonts"

# out file: (source file, characters to keep, axis limits: a number pins the axis, a (min, max) range trims it)
CUTS = {
    "allo-logo.woff2": ("AlloVariable.woff2", {"text": "Parth Kabra"}, {"ROND": 100, "opsz": 14, "wght": 750}),
}


def cut(source: str, chars: dict, axes: dict) -> TTFont:
    font = TTFont(SOURCE / source)
    options = subset.Options()
    options.layout_features = ["*"]  # keep every OpenType feature (ss01, tnum, ...) for the glyphs kept
    options.name_IDs = ["*"]
    subsetter = subset.Subsetter(options)
    if "text" in chars:
        subsetter.populate(text=chars["text"])
    else:
        subsetter.populate(unicodes=subset.parse_unicodes(chars["unicodes"]))
    subsetter.subset(font)
    if axes:
        font = instantiateVariableFont(font, axes)
    font.flavor = "woff2"
    return font


OUT.mkdir(parents=True, exist_ok=True)
for out, (source, chars, axes) in CUTS.items():
    cut(source, chars, axes).save(OUT / out)
    print(f"{out}: {(OUT / out).stat().st_size / 1024:.1f} KB")
