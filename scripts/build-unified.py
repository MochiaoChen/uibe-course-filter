"""Build a file:// preview of the extension UI; no local server required."""
from pathlib import Path
import json,re,zipfile,subprocess,sys,shutil
root=Path(__file__).resolve().parent.parent
ext=root/'extension-unified'
subprocess.run([sys.executable,str(root/'scripts/build-bookmarklet.py')],check=True)
out=root/'dist';out.mkdir(exist_ok=True)
html=(ext/'index.html').read_text()
css=(ext/'style.css').read_text()
core=(ext/'core.js').read_text().replace('export ','')
app=(ext/'app.js').read_text()
app=re.sub(r"^import .*?;\n",'',app,flags=re.M)
core+='\n'+(ext/'transfer.js').read_text().replace('export ','')
for name in ['timetable.js','planner.js']:
 source=(ext/name).read_text();core+='\n'+re.sub(r"^import .*?;\n",'',source,flags=re.M).replace('export ','')
app=app.replace("const response=await fetch('bookmarklet.txt');if(!response.ok)throw new Error('导出书签加载失败，请刷新页面。');$('#export-bookmark').href=await response.text();", "$('#export-bookmark').href="+json.dumps((ext/'bookmarklet.txt').read_text())+';')
core=core.replace("const css=await (await fetch('style.css')).text()",'const css='+json.dumps(css))
app=app.replace("const response=await fetch('live-bookmarklet.txt');if(!response.ok)throw new Error('自动同步书签加载失败，请刷新页面。');$('#live-bookmark').href=await response.text();", "$('#live-bookmark').href="+json.dumps((ext/'live-bookmarklet.txt').read_text())+';')
snapshot=json.loads((ext/'snapshot.json').read_text())
encoded=json.dumps(snapshot,ensure_ascii=False).replace('<','\\u003c').replace('\u2028','\\u2028').replace('\u2029','\\u2029')
app=app.replace("const response=await fetch('snapshot.json');if(!response.ok)throw new Error('本地课程文件加载失败。');useData(await response.json());",'useData('+encoded+');')
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
html=html.replace('<script type="module" src="app.js"></script>','<script type="module">'+core+'\n'+app+'</script>')
(out/'uibe-course-filter-offline-v0.4.0.html').write_text(html)
with zipfile.ZipFile(out/'uibe-course-filter-v0.4.0.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in ext.rglob('*'):
  if p.is_file():z.write(p,p.relative_to(root))
web=out/'web';web.mkdir(exist_ok=True)
for name in ['index.html','app.js','core.js','transfer.js','timetable.js','planner.js','style.css','bookmarklet.txt','live-bookmarklet.txt','LICENSE.txt']:
 shutil.copy2(ext/name,web/name)
(web/'snapshot.json').write_text(json.dumps({'rows':[],'main':None,'term':'尚未同步','exportedAt':'2026-11-30T00:00:00Z'},ensure_ascii=False))
print('Built offline HTML, extension ZIP and static web assets in dist/.')
