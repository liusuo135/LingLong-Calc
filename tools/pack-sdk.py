"""Reproducible offline developer kit, no legacy examples or market packages."""
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
files=['LICENSE','src/engine.mjs','src/registry.mjs','sdk/prompts/v4.json','sdk/check.mjs']
files+=sorted(str(p) for p in Path('sdk').glob('*.md'))
files+=['sdk/'+k+'.json' for k in ['categories','icons','capabilities','schema']]
with ZipFile('dist/LingLong-SDK.zip','w') as z:
    for file in files:
        z.writestr(ZipInfo(file),Path(file).read_bytes(),compress_type=ZIP_DEFLATED)
