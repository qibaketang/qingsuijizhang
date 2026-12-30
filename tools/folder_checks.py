"""Run after more_device_checks.py on a clean Qingsui36 AVD, or resume in the folder picker."""
from emulator_checks import *
verify_device()
data=state()
assert data['auto']['enabled'] and not data['auto']['watch'] and not data['auto']['removeShot']
assert [r.get('cents') for r in data['records']]==[1680,2540,520,3650]
if '--picker' not in sys.argv:
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.7)
    shell('input','swipe',450,1380,450,420,470)
    time.sleep(.7)
    tap('自动检查新截图')
    tap('选择文件夹')
tap('Pictures')
tap('QingsuiFixtures')
tap('USE THIS FOLDER')
tap('ALLOW')
time.sleep(4)
assert state()['auto']['watch'] and not state()['auto']['removeShot']
assert state()['records']==data['records'],'Existing screenshots should be skipped'
snapshot('folder')
print('Opt-in succeeded. Previously existing receipts ignored.',flush=True)
before=set(shell('ls','/sdcard/Pictures/QingsuiFixtures').splitlines())
fixture(10,2)
for _ in range(34):
    time.sleep(1.5)
    result=state()
    if len(result['records'])>len(data['records']):break
print([(i['channel'],i['cents'],i['status']) for i in result['inbox']][-2:],flush=True)
assert [r.get('cents') for r in result['records']]==[1680,2540,520,3650,5730]
assert result['inbox'][-1]['channel']=='folder'
after=set(shell('ls','/sdcard/Pictures/QingsuiFixtures').splitlines())
assert len(after-before)==1,'Default should keep the original screenshot'
print('New 57.30 receipt booked. Its original image is preserved.',flush=True)
start()
tap("自动检查新截图")
assert not state()['auto']['watch']
start()
fixture(10,5)
start()
time.sleep(3)
assert state()['records']==result['records']
print("Folder monitoring stopped. Disabled watcher left ledger unchanged.",flush=True)
