"""Exercise only the signed app in the previously seeded, project-owned Android 16 AVD."""
from ocr_review_checks import fields,ui
from emulator_checks import *
import hashlib,zipfile
verify_device()
stage=sys.argv[1] if len(sys.argv)>1 else 'all'
previous=json.loads((out/'signed-ocr-115.json').read_text('utf8'))
original=json.loads((out/'upgrade-start.json').read_text('utf8'))
assert previous['retained']==1206 and previous['picker']==1870 and previous['share']==2980
old=base/'交付/历史版本/1.1.5/青穗记账-v1.1.5.apk'
apk=base/'交付/青穗记账-v1.1.6.apk'
def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()
assert digest(old)==previous['sha256']
info=dict(version='1.1.6',sdk=36,old=previous['sha256'],sha256=digest(apk))
progress=out/'signed-update-116.json'
if progress.is_file() and stage not in ('all','candidate'):
    done=json.loads(progress.read_text('utf8'))
    assert done['sha256']==info['sha256']
    info.update(done)
with zipfile.ZipFile(apk) as z:
    assert len(json.loads(z.read('assets/sources.json')))==12
    for f in ['receipt.html','receipt.js','app.js','ledger.js','index.html','app.css','sources.json']:
        assert z.read('assets/'+f)==(base/'app/src/main/assets'/f).read_bytes()
def record(k,v):
    info[k]=v
    progress.write_text(json.dumps(info,indent=2,ensure_ascii=False),'utf8')
    print('PASS',k,v,flush=True)
def verify(version):
    data=shell('dumpsys','package',app)
    assert 'DEBUGGABLE' not in data and 'versionName='+version in data
    assert 'firstInstallTime='+original['installed'] in data
    assert shell('pm','path',test)
def restart():
    shell('am','force-stop',app)
    start()
    find('切换账本，当前Demo',True)
def count(n,name=''):
    restart()
    find('120,721,001.39',True)
    if name:snapshot('116-'+name+'-home')
    tap('我的')
    find('已记录 '+str(n)+' 条账单',True)
    if name:snapshot('116-'+name+'-count')
    tap('首页')
def back():
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.7)
def open_form(name,fixture_number=None):
    if fixture_number:fixture(fixture_number,4.0)
    find('核对并填写账单',True)
    snapshot('116-'+name+'-preview')
    tap('核对并填写账单')
    find('确认入账')
    values=[v for v,_ in fields()]
    print(name,values[:4],flush=True)
    snapshot('116-'+name+'-form')
    return values
def save(name,amount,date,merchant=None):
    tap('确认入账')
    find('查看当天账单',True)
    find(amount,True)
    if merchant:find(merchant,True)
    find(date,True)
    snapshot('116-'+name+'-saved')
def select(n):
    tap('选择付款截图',True)
    time.sleep(.6)
    tap('QingsuiFixture'+str(n)+'-',True)
    time.sleep(3.2)
def amount(value):
    tree=ui()
    nodes=[n for n in tree.iter('node') if 'EditText' in n.get('class','')]
    assert nodes and nodes[0].get('text') in ('请输入金额','')
    shell('input','tap',*center(nodes[0]))
    time.sleep(.7)
    shell('input','text',value)
    time.sleep(.5)
    if 'mInputShown=true' in shell('dumpsys','input_method'):back()
    assert fields()[0][0]==value
if stage=='all':
    verify('1.1.5')
    count(1206,'before')
    assert 'Success' in command('install','-r',apk,timeout=120)
elif stage=='candidate':
    verify('1.1.6')
    prev=json.loads(progress.read_text('utf8'))
    assert prev['upgraded']==1206 and prev['old']==previous['sha256']
    assert prev['sha256']==digest(base/'.tooling/release-candidate-116.apk')
    count(1206)
    assert 'Success' in command('install','-r',apk,timeout=120)
    info['testedCandidate']=prev['sha256']
    stage='installed'
verify('1.1.6')
if stage in ('all','installed'):
    count(1206,'updated')
    record('upgraded',1206)
    record('monthTotal',12072100139)
    prior=open_form('water',43)
    assert prior[:3]==['29.80','清泉自来水有限公司','水费缴纳']
    tap('确认入账')
    find('另记一笔')
    snapshot('116-water-duplicate')
    tap('取消')
    back();back()
    record('duplicateCancelled',True)
if stage in ('all','installed','coupon'):
    count(1206)
    values=open_form('coupon',49)
    assert values[0]=='1585.69' and '24.16' in values,values
    save('coupon','1,585.69','2026-11-10')
    find('1,609.85',True)
    find('24.16',True)
    record('coupon',[158569,2416])
if stage in ('all','installed','coupon','refund'):
    count(1207)
    values=open_form('refund',50)
    assert values[0]=='26.58',values
    save('refund','+26.58','2026-11-10')
    record('refund',2658)
if stage in ('all','installed','coupon','refund','partial'):
    count(1208)
    values=open_form('partial',51)
    assert values[0] in ('','请输入金额') and values[1:3]==['街角超市','日用品']
    amount('17.82')
    snapshot('116-filled-form')
    save('filled','17.82','2026-11-18','街角超市')
    record('manual',1782)
if stage in ('all','installed','coupon','refund','partial','picker'):
    count(1209)
    fixture(53,1)
    fixture(52,1.3)
    restart()
    tap('快捷记账',True)
    tap('识别付款截图',True)
    select(52)
    find('32.70',True)
    select(53)
    blank=fields()
    assert not any('32.70' in (v or '') for v,_ in blank)
    find('手动填写账单')
    snapshot('116-picker-failed')
    record('failedCleared',True)
    select(52)
    values=open_form('picked')
    assert values[0]=='32.70'
    save('picked','32.70','2026-11-16',values[1])
    record('picker',3270)
if stage in ('all','installed','coupon','refund','partial','picker','multi'):
    count(1210)
    choices=open_form('choices',45)
    assert choices[0] in ('','请输入金额')
    tap('12.50',True)
    assert fields()[0][0]=='12.50'
    tap('月光超市',True)
    assert [x[0] for x in fields()][:2]==['32.60','月光超市']
    snapshot('116-selected')
    back();back()
    record('selected',3260)
    count(1210,'final')
    record('retained',1210)
    home()
