"""Optional additional checks on the dedicated disposable AVD after release_checks.py."""
from emulator_checks import *
verify_device()
assert 'DEBUGGABLE' not in shell('dumpsys','package',app)
report=json.loads((out/'release-report.json').read_text(encoding='utf8'))
assert report['ocr'] and report['applications']==12
def back():
    shell('input','keyevent','KEYCODE_BACK')
    time.sleep(.75)
def down():
    shell('input','swipe',460,1360,460,400,490)
    time.sleep(.8)
def open_app():
    shell('am','force-stop',app)
    start()
    find('36.50',True)
if '--voice' in sys.argv:
    assert 'No activity found' in shell('cmd','package','resolve-activity','--brief','-a','android.speech.action.RECOGNIZE_SPEECH')
    open_app()
    tap('快捷记账')
    tap('语音记账',True)
    tap('点此说话')
    time.sleep(.2)
    snapshot('release-voice')
    tap('文字')
    find('手动填写')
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
    assert len(fields())==1
    enter(0,'13.85')
    find('-13.85',True)
    snapshot('release-text')
    back()
    find('36.50',True)
    print('Absent voice provider: fallback to text and back without a new record.',flush=True)
if '--delete-fixture' in sys.argv:
    assert shell('pm','path',test)
    folder='/sdcard/Pictures/QingsuiFixtures'
    def names():return {x for x in shell('ls',folder).splitlines() if x}
    before=names()
    assert before and all(re.fullmatch(r'(QingsuiFixture\d{13}\.png|青穗账本-\d{4}-\d\d-\d\d\.qsbackup)',x) for x in before)
    open_app()
    tap('我的');tap('自动记账')
    tap('启用自动记账');tap('同意并继续')
    find('自动记账教程',True)
    back();down()
    tap('自动检查新截图');tap('选择文件夹')
    time.sleep(1.0)
    layout=command('exec-out','uiautomator','dump','/dev/tty')
    if 'Files in QingsuiFixtures' not in layout:
        if 'Files in Pictures' not in layout:tap('Pictures')
        tap('QingsuiFixtures')
    find('Files in QingsuiFixtures')
    tap('USE THIS FOLDER')
    tap('ALLOW')
    time.sleep(3)
    tap('识别后自动删除截图')
    tap('同意删除')
    time.sleep(1.1)
    snapshot('release-delete-setting')
    assert names()==before
    fixture(10,1.5)
    assert len(names()-before)==1
    for i in range(30):
        time.sleep(1.5)
        if names()==before:break
    assert names()==before, 'The new receipt was not automatically removed.'
    print('New fixture removed after booking, previous files kept.',flush=True)
    fixture(10,5)
    start()
    time.sleep(3)
    assert len(names()-before)==1,'Duplicate receipt must not be deleted'
    tap('识别后自动删除截图')
    tap('自动检查新截图')
    shell('input','swipe',440,380,440,1430,500)
    time.sleep(.85)
    tap('启用自动记账')
    open_app()
    find('57.30',True)
    snapshot('release-folder')
    assert before.issubset(names())
    print('57.30 present, duplicate file preserved and automatic collection disabled.',flush=True)
