"""Create a static, redistributable Chinese UI cut from Noto Sans SC."""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont
import sys

base=Path(__file__).resolve().parents[1]
path=base/'Content/Folio/Fonts'
path.mkdir(parents=True,exist_ok=True)
text=''.join(chr(c) for c in range(32,127))
text+='……，。！？「」【】‘’“”《》、；：—★☆·○×＋−→↔✓，　丨／～％·名将登场胜负撤回启程上阵羁绊杀敌护盾胜战开局'
for root in [base.parent/'src',base/'Source/Shuihu',base/'Content/Folio/Rules']:
    for p in root.iterdir():
        if p.suffix in ['.h','.cpp','.inl','.cjs','.js']:
            text+=p.read_text(encoding='utf-8')
tt=TTFont(sys.argv[1])
opt=subset.Options()
opt.recalc_average_width=True
opt.layout_features=[]
glyphs=subset.Subsetter(options=opt)
glyphs.populate(text=text)
glyphs.subset(tt)
if 'fvar' in tt:
    instantiateVariableFont(tt,{'wght':530},inplace=True)
for id,name in [(1,'Folio Song'),(2,'Regular'),(3,'Folio Song Regular'),(4,'Folio Song Regular'),(6,'FolioSong-Regular')]:
    for record in tt['name'].names:
        if record.nameID==id:
            record.string=name.encode(record.getEncoding())
tt.save(path/'Shuihu.ttf')
print('Chinese UI subset',len(tt.getBestCmap()),'code points', (path/'Shuihu.ttf').stat().st_size,'bytes')
