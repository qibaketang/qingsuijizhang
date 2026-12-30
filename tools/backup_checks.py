"""Encrypted backup roundtrip for the five synthetic receipts on the project's isolated emulator."""
from emulator_checks import *
verify_device()
expected=[1680,2540,520,3650,5730]
data=state()
assert [r.get('cents') for r in data['records']]==expected and data['auto']['enabled'] and not data['auto']['watch']
def fields():
    time.sleep(.5)
    shell('uiautomator','dump','/sdcard/qingsui-test-layout.xml')
    return [center(n) for n in ET.fromstring(command('exec-out','cat','/sdcard/qingsui-test-layout.xml')).iter('node') if n.get('class')=='android.widget.EditText' and n.get('bounds')!='[0,0][0,0]']
def enter(field,value):
    pos=fields()[field]
    shell('input','tap',*pos)
    time.sleep(.45)
    shell('input','text',value)
    time.sleep(.4)
    if "mInputShown=true" in shell('dumpsys','input_method'):shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.4)
if '--picker' not in sys.argv:
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.8)
    tap('数据备份')
    assert len(state()['records'])==5 and len(fields())==2
    enter(0,'QingSuiDemo8')
    enter(1,'QingSuiDemo8')
    tap('导出完整备份')
    time.sleep(1.4)
    find('Files in QingsuiFixtures')
    tap('SAVE')
    time.sleep(2)
    snapshot("backup")
    lst=shell('ls','/sdcard/Pictures/QingsuiFixtures').splitlines()
    file=[p for p in lst if p.endswith('.qsbackup')][-1]
    content=command("exec-out","cat","/sdcard/Pictures/QingsuiFixtures/"+file,raw=True)
    assert content.startswith(b'QINGSUI1') and b'ledger.json' not in content
    print('App backup',file,len(content))
    (out/'sample-android.qsbackup').write_bytes(content)
    tap('从备份文件恢复',True)
    time.sleep(1.2)
files=[p for p in shell('ls','/sdcard/Pictures/QingsuiFixtures').splitlines() if p.startswith('青穗账本-') and p.endswith('.qsbackup')]
assert len(files)==1
find('Files in QingsuiFixtures')
shell("input","swipe",380,1450,380,510,580)
time.sleep(.7)
tap(files[0])
enter(0,'QingSuiDemo8')
tap('确定')
time.sleep(.6)
snapshot('restore')
tap('恢复并替换')
time.sleep(2)
result=state()
assert not result['auto']['enabled'] and not result['auto']['access'] and not result['auto']['watch']
assert result['records']==data['records'] and result['inbox']==data['inbox']
shell('am','force-stop',app)
start()
assert state()['records']==data['records']
snapshot('restored')
print('Encrypted Android backup and restore: 5/5 records preserved, inbox preserved, opt-in permissions reset.')
