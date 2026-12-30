"""In-app, synthetic screenshot transfer checks on the project emulator only."""
from emulator_checks import *
verify_device()
def ui():
    for _ in range(3):
        shell('uiautomator','dump','/sdcard/qingsui-test-layout.xml')
        raw=command('exec-out','cat','/sdcard/qingsui-test-layout.xml')
        if raw.startswith('<?xml'):return ET.fromstring(raw)
    raise RuntimeError('Emulator did not return a layout')
def fields():
    return [(n.get('text'),n.get('content-desc')) for n in ui().iter('node') if 'EditText' in n.get('class','')]
def click(x,y):
    shell('input','tap',x,y)
    time.sleep(.95)
def collect(n):
    fixture(n,3)
    snapshot('115-image'+str(n))
    tap('核对并填写账单')
    snapshot('115-transfer'+str(n))
    before=fields()
    print(n,str(before)[:235],flush=True)
    return before
if __name__=='__main__':
    before=state()
    for n in (43,44,45,47,48):
        collect(n)
        assert state()['records']==before['records']
        assert state()['inbox']==before['inbox']
        shell('input','keyevent','KEYCODE_BACK')
        time.sleep(.45)
        shell('input','keyevent','KEYCODE_BACK')
        time.sleep(.45)
