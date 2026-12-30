"""Build a local end-user bundle from the tested APK and a source allow-list."""
from pathlib import Path
from hashlib import sha256
from base64 import b64encode
from zipfile import ZipFile,ZIP_DEFLATED
import json,re,shutil
root=Path(__file__).resolve().parent.parent
dest=root/'交付'
assets=root/'test-results'
dest.mkdir(exist_ok=True)
apk=dest/'青穗记账-v1.1.14.apk'
def digest(path):return sha256(path.read_bytes()).hexdigest()
checksum=digest(apk)
def report(name):
    return json.loads((assets/(name+'.json')).read_text('utf8'))
update=report('signed-update-116')
assert update['sha256']==digest(dest/'历史版本/1.1.6/青穗记账-v1.1.6.apk') and update['version']=='1.1.6' and update['sdk']==36
assert update['upgraded']==1206 and update['retained']==1210 and update['monthTotal']==12072100139
assert update['coupon']==[158569,2416] and update['refund']==2658
assert update['manual']==1782 and update['picker']==3270 and update['selected']==3260
assert update['duplicateCancelled'] and update['failedCleared']
restored=report('restore-116')
assert restored==dict(sha256=update['sha256'],records=update['retained'],books=2,linked=4,
                     amounts=[update['coupon'][0],update['refund'],update['manual'],update['picker']])
assert report('signed-probe-116')==dict(sha256=update['sha256'],retained=update['retained'],closed=True,serviceRestored=True)
latest=report('signed-order-1114')
assert latest['sha256']==checksum and latest['version']=='1.1.14' and latest['updated']
assert latest['retained']==1210 and latest['monthTotal']==update['monthTotal'] and latest['sameInstall']
assert latest['water']==2980 and latest['coupon']==[158569,2416] and latest['refund']==2658 and latest['duplicateCancelled']
assert latest['previous']=='1.1.13' and latest['old']==digest(dest/'历史版本/1.1.13/青穗记账-v1.1.13.apk')
assert report('signed-bookshop-1114')==dict(sha256=checksum,price=5875,discount=425,retained=1210,warning=True)
assert report('signed-probe-1114')==dict(sha256=checksum,retained=1210,closed=True,serviceRestored=True)
context=report('context-1114')
lab_apk=root/'.tooling/receipt-fixture-build/outputs/apk/debug/app-debug.apk'
assert context['version']==latest['version'] and context['total']==context['initial']+2
assert context['sha256']==digest(lab_apk)
assert len(context['quiet'])==21 and len(context['review'])==19 and len(context['wx'])==6
assert context['automatic']==4721 and context['confirmed']==20300 and context['discount']==500
assert context['serviceRestored'] and context['noButton']
blank=report('blank-1114')
assert blank['sha256']==context['sha256'] and blank['restored'] and blank['before']==blank['after']
assert blank['reviewed']==[34,106] and blank['rejected']==[102,105,107]
assert blank['disabled']==106 and blank['otherSource']==34 and 108 in context['quiet']
assert all(n in context['review'] for n in [109,110,111])
discount=report('discount-1111')
assert discount['version']=='1.1.11' and discount['price']==5875 and discount['discount']==425
assert discount['reopened']==discount['saved']==discount['cancelled']+1 and discount['blocked']==[75,76,77] and discount['manual']==79
order=report('order-119-after')
assert order['cancelled']==7 and order['saved']==order['reopened']==8 and order['cents']==126378
assert report('alipay-118-after')['cents']==3370
signed=report('signed-ocr-115')
assert signed['sha256']==update['old']==digest(dest/'历史版本/1.1.5/青穗记账-v1.1.5.apk')
assert signed['retained']==update['upgraded'] and signed['partial'] and signed['choice']==3260
assert signed['share']==2980 and signed['picker']==1870
run=report('release-report-115')
assert run['sha256']==update['old'] and run['ocr'] and run['applications']==12 and run['version']=='1.1.5'
assert run['upgrade'] and run['sameInstallTime'] and run['preservedAmount']==3650 and run['previewCancelled']
assert run['oldSha256']==digest(dest/'历史版本/1.1.4/青穗记账-v1.1.4.apk')
cover=report('cover-device-115')
assert cover['sha256']==run['sha256'] and cover['sample']==158939 and cover['remaining']==41061
assert cover['afterRestart'] and cover['narrow'] and cover['additional']==1200 and cover['total']==update['monthTotal']
web=report('screenshot-checks')
assert web==dict(saved=4,corrected=2050,partial=2890,selected=3260,exactOrder=True,encryptedRoundTrip=True)
sequence=report('sequence-report')
assert sequence['cancelNoWrite'] and sequence['sameWindow']==3708 and sequence['action']==4280
assert sequence['notification']==1380 and sequence['more']==8 and sequence['ignored']==3
sheet=report('window-report')
assert sheet['version']=='1.1.6' and sheet['noRepeat'] and sheet['saved']==4020
assert len(sheet['previews'])==9 and sum(1 for x in sheet['previews'] if x['action'] is not None)==2
ticks=report('refresh-116')
assert [v[0] for v in ticks]==[0,20,50,95,157,185] and all(v[1:]==[5,5,False] for v in ticks)
pixels=report('cover-pixels-115')
assert [x['scenario'] for x in pixels]==['empty','sample','many','reopened']
assert len({(x['top'],x['height']) for x in pixels})==1 and pixels[0]['height']>0
layout=json.loads((assets/'cover-layout.json').read_text('utf8'))
assert len(layout)==108
for w in (320,360,390,393,430,1024):
    for large in [True,False]:
        tests=[t for t in layout if t['width']==w and t['big']==large]
        assert len(set(t['scenario'] for t in tests))==9
        assert all(t[k]==tests[0][k] for t in tests for k in ('height','art','row','buttons'))
longRun=json.loads((assets/'continuous-refresh.json').read_text('utf8'))
assert longRun[-1][0]>=185 and all(v[1:]==[1,1,False] for v in longRun)
receipts=json.loads((assets/'receipt-device-report.json').read_text('utf8'))
assert receipts[-1]['booked']==10 and receipts[-1]['inbox']==11 and not any(s['case']=='failure' for s in receipts)
assert len(json.loads((assets/'more-receipts.json').read_text('utf8')))>=8
assert len(json.loads((assets/'review-report.json').read_text('utf8')))>=12
launch=json.loads((assets/'emulator-report.json').read_text('utf8'))
assert [x['count'] for x in launch]==[1,1,2,2,2,3,3]
with ZipFile(apk) as z, ZipFile(lab_apk) as lab:
    assert z.testzip() is None
    for f in ['app.js','index.html','app.css','ledger.js','sources.json','receipt.js','receipt.html']:
        assert z.read('assets/'+f)==(root/'app/src/main/assets'/f).read_bytes()
        if f!='sources.json':
            assert z.read('assets/'+f)==lab.read('assets/'+f),f
    assert not any(f.endswith(('.pem','.jks','.p12','.key','.dpapi')) or 'local_dav_test' in f for f in z.namelist())
    assert b'receipt.js' in z.read('assets/receipt.html') and b'app.js' not in z.read('assets/receipt.html')
    assert len(z.read('assets/receipt.js'))*2<len(z.read('assets/app.js'))
    assert len(json.loads(z.read('assets/sources.json')))==12
    assert b'ledger.wxtest' not in z.read('assets/sources.json')
preview='青穗记账-电脑体验版.html'
shutil.copyfile(root/'dist'/preview,dest/preview)
sample='识别测试样例-36.50元.png'
shutil.copyfile(assets/'test-receipt.png',dest/sample)
source_template=(root/'docs/guide.html').read_text('utf8')
css=source_template.split('<style>',1)[1].split('</style>',1)[0]
params={'hash':checksum,'style':css,'size':f'{apk.stat().st_size/1e6:.1f}','extra':''}
extra=root/'.tooling/device-extras.log'
if extra.is_file() and 'duplicate file preserved' in extra.read_text('utf8'):
    params['extra']='另在正式版开启删除选项后，已记账的新测试图被移除，旧图和重复项保留。'
def replace(m):
    name=m.group(1)
    if name in params:return params[name]
    img=assets/(name+'.png')
    content=img.read_bytes()
    assert content.startswith(b'\x89PNG')
    return 'data:image/png;base64,'+b64encode(content).decode()
def html(template,filename):
    page=re.sub(r'\{\{([\w-]+)\}\}',replace,template)
    assert '{{' not in page
    (dest/filename).write_text(page,encoding='utf8')
html(source_template,'使用说明.html')
html((root/'docs/验证记录.html').read_text('utf8'),'验证记录.html')
basefiles=['.gitignore','README.md','build.gradle','settings.gradle','gradle.properties','gradlew','gradlew.bat','package.json','package-lock.json','app/build.gradle']
accepted=[root/t for t in basefiles]
types={'.java','.gradle','.properties','.jar','.html','.ts','.tsx','.css','.cjs','.mjs','.js','.json','.py','.ps1','.txt','.xml','.md'}
for directory in ('app/src','core','ui','tools','tests','gradle','docs'):
    for t in sorted((root/directory).rglob('*')):
        if not t.is_file() or t.suffix not in types or '__pycache__' in t.parts:continue
        assert t.resolve().is_relative_to((root/directory).resolve()) and not t.is_symlink()
        accepted.append(t)
name='青穗记账-源码.zip'
with ZipFile(dest/name,'w',compression=ZIP_DEFLATED,compresslevel=9) as arc:
    for t in accepted:
        path=t.relative_to(root).as_posix()
        assert all(p not in t.parts for p in ['.tooling','node_modules','build','.gradle','test-results','交付'])
        assert (b'-----BEGIN '+b'PRIVATE KEY-----') not in t.read_bytes(),path
        arc.write(t,'Qingsui/'+path)
with ZipFile(dest/name) as arc:
    assert arc.testzip() is None
    assert len(arc.namelist())==len(set(arc.namelist()))
    assert 'Qingsui/gradle/wrapper/gradle-wrapper.jar' in arc.namelist()
    assert 'Qingsui/app/src/main/AndroidManifest.xml' in arc.namelist()
    assert arc.read('Qingsui/core/ledger.js')==arc.read('Qingsui/app/src/main/assets/ledger.js')
    assert not any(t.lower().endswith(('.pem','.key','.jks','.ks','.p12','.dpapi','.jpg','.jpeg','.png','.apk','.qsbackup')) for t in arc.namelist())
    print('Verified',len(arc.namelist()),'source entries and core parity.')
files=[apk.name,preview,sample,'使用说明.html','验证记录.html',name]
(dest/'SHA256.txt').write_text(''.join(digest(dest/t)+'  '+t+'\n' for t in files),encoding='utf8')
for t in files:print(t,(dest/t).stat().st_size)
print('Verified signed Android 16 emulator APK',checksum)
