"""Additional device checks after enabling 微信单次补识别 in the Qingsui36 fixture."""
from receipt_device_checks import *
from pathlib import Path
import json
records=[]
def note(msg):
    records.append(msg);print('PASS',msg,flush=True)
    (out/'more-receipts.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),'utf8')
def run():
    assert state()['auto']['wxOcr']
    s=state()
    fixture(28)
    await_sheet()
    snapshot('wx-one-node')
    shell('input','keyevent','KEYCODE_BACK')
    await_sheet(False)
    time.sleep(1)
    assert s==state() and not seen()
    note('single WebView description, hardware Back and later ads')
    fixture(30)
    await_sheet()
    touch(306,338)
    await_sheet(False)
    assert s==state()
    note('tap outside the sheet does not add a record')
    fixture(32,1.15)
    await_sheet()
    time.sleep(3.1)
    await_sheet(False)
    assert s==state()
    note('underlying bill window exits and stale suggestion disappears')
    fixture(33,2.5)
    await_sheet()
    home();time.sleep(1.6)
    await_sheet(False)
    assert s==state()
    note('Home while reviewing')
    fixture(21,7.5)
    await_sheet()
    snapshot('wx-image-only')
    close()
    assert state()==s
    note('opt-in on-device OCR when a receipt has no amount node')
    fixture(22,4)
    assert not seen() and state()==s
    tile=app+'/.ReceiptTile'
    try:
        shell('cmd','statusbar','add-tile',tile)
        time.sleep(.7);shell('cmd','statusbar','expand-settings');time.sleep(1.7)
        shell('cmd','statusbar','click-tile',tile)
        await_sheet(True,9)
        time.sleep(1.1);snapshot('wx-manual-tile')
        close()
    finally:
        shell('cmd','statusbar','remove-tile',tile)
        shell('cmd','statusbar','collapse')
    assert state()==s
    note('tile only opens a suggestion when the user asks')
    fixture(29)
    assert money(3250)==(1,1),money(3250)
    bill=next(r for r in state()['records'] if r['cents']==3250)
    assert bill['discount']==650 and not seen()
    note('actual paid amount beats order total and signed discount')
    fixture(31,1.4)
    before=money(2843)
    shell('input','tap',390,530)
    time.sleep(3)
    assert before==money(2843)
    time.sleep(7.5)
    assert money(2843)==(1,1),money(2843)
    note('waiting at checkout records nothing, delayed result is automatically recorded once')
    assert all(i['status']!='duplicate' for i in state()['inbox'])
    print('All additional receipt checks passed.')
if __name__=='__main__':
    ready('--install' in sys.argv)
    try:run()
    except Exception:
        snapshot('more-receipt-error')
        raise
