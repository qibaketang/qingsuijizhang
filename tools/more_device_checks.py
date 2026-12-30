from emulator_checks import *
verify_device()
before=state()
assert before['auto']['enabled'] and all(r.get('merchant') in ['小满食堂','清泉咖啡','样例餐厅'] for r in before['records'])
tap('核对并填写账单')
tap('确认入账')
time.sleep(.7)
after=state()
assert len(after['records'])==len(before['records'])+1
assert after['records'][-1]['cents']==3650,after['records'][-1]
print('OCR confirmed, stored',after['records'][-1]['cents'],flush=True)
shell('am','force-stop',app)
start()
snapshot('reopened')
assert state()['records']==after['records']
print('Restart persistence OK',flush=True)
tap('我的');tap('自动记账');tap('自动记账支持的应用',True)
tap('支付宝');assert 'ali' not in state()['auto']['apps']
fixture(8,3)
assert len(state()['records'])==len(after['records'])
print('Channel disabled, transaction ignored',flush=True)
start()
tap('支付宝');assert 'ali' in state()['auto']['apps']
shell('input','keyevent','KEYCODE_BACK');time.sleep(.5)
tap('已识别的账单',True)
snapshot('recognized')
print('Android capture, persistence, settings OK')
