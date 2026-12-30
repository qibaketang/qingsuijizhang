"""Exercise the signed APK through its public UI using synthetic CSV on the disposable Qingsui36 AVD."""
from emulator_checks import *
from pathlib import Path
import hashlib
import csv
verify_device()
report=json.loads((out/'release-report.json').read_text('utf8'))
apk=base/'交付/历史版本/1.1.5/青穗记账-v1.1.5.apk'
assert report['sha256']==hashlib.sha256(apk.read_bytes()).hexdigest() and report['preservedAmount']==3650
assert report['version']=='1.1.5' and report['upgrade'] and shell('pm','path',test)
info=shell('dumpsys','package',app)
assert 'versionName=1.1.5' in info and 'DEBUGGABLE' not in info
installed=json.loads((out/'upgrade-start.json').read_text('utf8'))['installed']
assert ('firstInstallTime='+installed) in info
day=shell('date','+%Y-%m-%d')
assert re.fullmatch(r'\d{4}-\d\d-\d\d',day)
def fill(index,text):
    shell('uiautomator','dump','/sdcard/qingsui-test-layout.xml')
    root=ET.fromstring(command('exec-out','cat','/sdcard/qingsui-test-layout.xml'))
    inputs=[n for n in root.iter('node') if n.get('class')=='android.widget.EditText' and n.get('bounds')!='[0,0][0,0]']
    assert len(inputs)==2
    shell('input','tap',*center(inputs[index]))
    time.sleep(.7)
    shell('input','text',text)
    time.sleep(.55)
    if 'mInputShown=true' in shell('dumpsys','input_method'):shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.6)

def source(name,values):
    file=base/'.tooling'/name
    with file.open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(['日期','时间','收支类型','实付金额','分类','商户名称','优惠金额','来源','交易编号'])
        for i,(clock,price,discount,category,merchant) in enumerate(values):
            writer.writerow([day,clock,'支出',price,category,merchant,discount,'样例',name+'-item-'+str(i)])
    path='/sdcard/Download/'+name
    command('push',file,path)
    shell('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+path)
    time.sleep(1.5)

def choose(name,count):
    tap('更多')
    tap('导入导出',True)
    tap('选择账单文件',True)
    time.sleep(1)
    snapshot('cover-picker')
    try:x,y=find(name,True,2)
    except AssertionError:
        tap('Show roots',True)
        tap('Downloads',True)
        x,y=find(name,True)
    shell('input','tap',x,y)
    find('可导入 '+str(count)+' 笔',True)
    tap('确认导入')
    approve(count)

def approve(count):
    find('导入到「Demo」？')
    find('将新增 '+str(count)+' 笔账单',True)
    tree=ET.fromstring(command('exec-out','cat','/sdcard/qingsui-test-layout.xml'))
    buttons=[n for n in tree.iter('node') if n.get('clickable')=='true' and '确认导入' in (n.get('text'),n.get('content-desc'))]
    # Android can expose both the preview button and the dialog action.
    assert buttons
    shell('input','tap',*center(buttons[-1]))
    time.sleep(3.3)

def check_point(name,amount,remaining=None):
    pt=find(amount,True)
    if remaining:find(remaining,True)
    time.sleep(.8)
    snapshot('cover-'+name)
    print(name,amount,remaining,'position',pt,flush=True)
    return pt

def restart():
    shell('am','force-stop',app)
    start()

def seed():
    restart()
    find('36.50',True)
    tap('我的')
    find('已记录 1 条账单',True)
    tap('首页')
    tap('切换账本',True)
    tap('新建账本',True)
    find('保存账本',True)
    fill(0,'Demo')
    fill(1,'2000')
    tap('保存账本')
    find('切换账本，当前Demo',True)
    time.sleep(3)
    find('2,000.00',True)
    snapshot('cover-empty')
    print('Second, empty test book with a 2000 CNY budget',flush=True)

def sample():
    name='QingsuiSample.csv'
    source(name,[('09:01','1585.69','24.16','购物消费-服饰鞋包','南风服装店'),
        ('08:46','0.10','0','购物消费','会员卡'),('07:35','3.60','0','食品餐饮-早餐','小满早餐店')])
    choose(name,3)
    sample_check()

def sample_check():
    find('-1,585.69',True)
    find('1,609.85',True)
    find('惠24.16',True)
    check_point('sample','-1,589.39','410.61')
    print('Sample imported and the two prices are present',flush=True)

def many():
    name='QingsuiBulk.csv'
    source(name,[(f'{(i//60):02d}:{(i%60):02d}',f'{100000+i}.01','0','购物消费','测试账单 '+str(i+1)) for i in range(1200)])
    choose(name,1200)
    total=158939+sum(10000001+i*100 for i in range(1200))
    expect=f'{total/100:,.2f}'
    check_point('many',expect)
    tap('我的')
    find('已记录 1204 条账单',True)
    snapshot('cover-count')
    tap('首页')
    restart()
    check_point('reopened',expect)
    print('1200 extra records, full monthly total kept after cold launch',flush=True)
    return total
def narrow():
    data=json.loads((out/'cover-device.json').read_text('utf8'))
    assert data['total']==12072100139 and data['sha256']==report['sha256']
    assert shell('wm','size')=='Physical size: 780x1688' and '320' in shell('wm','density')
    restart()
    find('切换账本，当前Demo',True)
    find('120,721,001.39',True)
    tap('我的')
    find('已记录 1204 条账单',True)
    tap('升级到高级版',True)
    tap('免费开通')
    tap('放大文字',True)
    shell('input','keyevent','KEYCODE_BACK')
    tap('首页')
    time.sleep(2)
    snapshot('cover-large')
    try:
        shell('wm','size','640x1380')
        time.sleep(2.8)
        find('120,721,001.39',True)
        snapshot('cover-narrow')
        tap('金额明细',True)
        for amount in ['-120,721,001.39','-120,719,001.39','支出　120,721,001.39']:
            find(amount,True)
        snapshot('cover-exact')
        shell('input','keyevent','KEYCODE_BACK')
        print('PASS 320 dp Android layout with large text and exact cents in the drilldown.',flush=True)
        data['narrow']=True
        (out/'cover-device.json').write_text(json.dumps(data,indent=2),'utf8')
    finally:
        shell('wm','size','reset')
stage=sys.argv[1] if len(sys.argv)>1 else 'all'
if stage in ('all','seed'):seed()
if stage in ('all','sample'):sample()
if stage=='confirm-sample':
    approve(3)
    sample_check()
if stage in ('all','confirm-sample','many'):
    total=many()
    (out/'cover-device.json').write_text(json.dumps(dict(sha256=report['sha256'],sample=158939,remaining=41061,
        additional=1200,total=total,afterRestart=True),indent=2),'utf8')
if stage in ('all','narrow'):narrow()
