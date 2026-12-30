"""Export from the signed, deliberately seeded Qingsui36 test book. Never restore over it."""
from emulator_checks import *
from ocr_review_checks import ui
import hashlib
verify_device()
ref=json.loads((out/'signed-update-116.json').read_text('utf8'))
assert ref['retained']==1210 and ref['sha256']==hashlib.sha256((base/'交付/青穗记账-v1.1.6.apk').read_bytes()).hexdigest()
assert 'firstInstallTime='+json.loads((out/'upgrade-start.json').read_text('utf8'))['installed'] in shell('dumpsys','package',app)
assert 'versionName=1.1.6' in shell('dumpsys','package',app)
def folders():
    dirs=['/sdcard/Pictures/QingsuiFixtures','/sdcard/Download','/sdcard/Documents','/sdcard/Pictures']
    return {folder+'/'+name for folder in dirs for name in shell('ls','-1',folder).splitlines()
            if re.fullmatch('青穗账本-[0-9-]+( ?\\([0-9]+\\))?\\.qsbackup',name)}
def enter(index):
    edits=[n for n in ui().iter('node') if 'EditText' in n.get('class','')]
    assert len(edits)==2 and edits[index].get('password')=='true'
    shell('input','tap',*center(edits[index]))
    time.sleep(.5)
    shell('input','text','ReceiptTest116')
    time.sleep(.45)
    if "mInputShown=true" in shell('dumpsys','input_method'):shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.6)
shell('am','force-stop',app)
start()
find('切换账本，当前Demo',True)
tap('我的')
find('已记录 1210 条账单',True)
tap('数据备份')
find('导出完整备份',True)
initial=folders()
enter(0)
enter(1)
tap('导出完整备份')
time.sleep(1.3)
find('青穗账本-',True)
tap('SAVE')
time.sleep(2.3)
find('已导出当前版本',True)
snapshot('116-backup')
created=folders()-initial
assert len(created)==1,len(created)
path=next(iter(created))
target=out/'synthetic-signed-116.qsbackup'
command('pull',path,target)
payload=target.read_bytes()
assert payload.startswith(b'QINGSUI1') and b'ledger.json' not in payload
print('PASS exported encrypted Android 16 fixture',len(payload),'bytes')
home()
