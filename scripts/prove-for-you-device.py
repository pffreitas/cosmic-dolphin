"""Run local feature journeys using only T3's supplied bound agent-device command."""
import json, os, re, subprocess, time, urllib.request, base64
from pathlib import Path
cli=os.environ['FOR_YOU_AGENT_DEVICE']
out=Path('docs/specs/for-you-feed/evidence/mac'); out.mkdir(exist_ok=True)
results=[r for r in json.loads((out/'native-results.json').read_text()) if r.get('passed')] if os.environ.get('FOR_YOU_RESUME') == '1' and (out/'native-results.json').exists() else []
def command(*args):
    r=subprocess.run([cli,*args],text=True,capture_output=True)
    with (out/'native-commands.log').open('a') as f: f.write(' '.join(args)+'\n'+r.stdout+r.stderr+'\n')
    if r.returncode: raise RuntimeError(r.stdout+r.stderr)
    return r.stdout

def proof(name=None):
    d=json.load(urllib.request.urlopen('http://127.0.0.1:3039/proof'))
    if name: (out/(name+'.json')).write_text(json.dumps(d,indent=2))
    return d

def control(**data):
    req=urllib.request.Request('http://127.0.0.1:3039/proof',data=json.dumps(data).encode(),headers={'content-type':'application/json'})
    return json.load(urllib.request.urlopen(req))

def snap(name=None,contains=None):
    deadline=time.monotonic()+20
    while True:
        s=command('snapshot','-i')
        if not contains or contains in s: break
        if time.monotonic()>deadline: raise AssertionError('Missing '+contains+'\n'+s)
        time.sleep(.2)
    if name: (out/(name+'.txt')).write_text(s)
    return s

def tap(label):
    if label == 'Undo':
        tree=json.loads(command('snapshot','-i','--json'))['data']['nodes']
        node=next(n for n in tree if n.get('label')=='Undo')
        r=node['rect']
        # Base floating navigation covers the button center; use its visible right edge.
        return command('press',str(round(r['x']+r['width']*.85)),str(round(r['y']+r['height']/2)),'--settle')
    s=snap()
    matches=re.findall(r'^(@e\S+) \[(?:button|other|link)\] "'+re.escape(label)+r'"',s,re.M)
    if len(matches)!=1: raise AssertionError('Expected one '+label+'\n'+s)
    return command('press',matches[0],'--settle')

def fill(label,text):
    s=snap(); ref=re.search(r'^(@e\S+) \[(?:text-field|text-view)\] "'+re.escape(label)+r'"',s,re.M)
    if not ref: raise AssertionError(s)
    command('fill',ref[1],text,'--settle')

def home(mode=None):
    if mode:
        control(mode=mode); account("a")
    command('open','com.cosmicdolphin.app','cosmicdolphin:///','--relaunch','--metro-port','8087')
    return snap(contains='Save your first link.' if mode=='new' else 'Feed scope')

def done():
    tap('More actions for Recovered old reading'); tap('Mark done')

def check(name,fn):
    if any(r['case']==name for r in results): return
    fn(); results.append({'case':name,'passed':True}); (out/'native-results.json').write_text(json.dumps(results,indent=2))

def undo():
    home('recovered'); control(holdRead=True); done()
    held=proof('native-undo-held'); assert held['held'].get('read')==1
    count=lambda d:len([e for e in d['events'] if e['path'].endswith('/feed') and e['phase']=='issued'])
    control(release=True)
    snap('native-undo-caught-up',contains="You're caught up")
    ack=proof('native-undo-ack'); assert count(ack)==count(held)+1
    tap('Undo'); s=snap('native-undo-restored',contains='Open Recovered old reading')
    assert s.count('[button] "Open Recovered old reading"')==1
    d=proof('native-undo-restored'); assert next(b for b in d['bookmarks'] if b['title']=='Recovered old reading')['read_at'] is None

def rollback():
    home('recovered'); control(failRead=True); done()
    snap('native-rollback',contains='Open Recovered old reading')
    d=proof('native-rollback'); assert any(e.get('status')==503 and e['path'].endswith('/read') for e in d['events'])
    assert next(b for b in d['bookmarks'] if b['title']=='Recovered old reading')['read_at'] is None

def state(mode,text,absent=None):
    home(mode); s=snap('native-'+mode,contains=text)
    if absent: assert absent not in s
    command('screenshot',str(out/('native-'+mode+'.png')))
    proof('native-'+mode)

def public():
    home('public-zero'); snap('native-public-home',contains='Open Public fallback reading'); tap('Open Public fallback reading')
    snap('native-public-detail',contains='Public fallback reading'); d=proof('native-public-detail')
    assert any(e['path']=='/api/v1/bookmarks/shared/proofpublic1' and e.get('status')==200 for e in d['events'])
    pub=next(b for b in d['bookmarks'] if b['title']=='Public fallback reading')
    assert not any(e['path']=='/api/v1/bookmarks/'+pub['id'] for e in d['events'])
    command('screenshot',str(out/'native-public-detail.png'))

def unavailable():
    home('public-zero'); snap(contains='Open Public fallback reading'); control(privatePublic=True); tap('Open Public fallback reading')
    s=snap('native-public-unavailable',contains='Something went wrong')
    d=proof('native-public-unavailable'); pub=next(b for b in d['bookmarks'] if b['title']=='Public fallback reading')
    assert not any(e['path']=='/api/v1/bookmarks/'+pub['id'] for e in d['events'])
    assert any(e['path']=='/api/v1/bookmarks/shared/proofpublic1' and e.get('status')==404 for e in d['events'])

def cached_error():
    home('recovered'); snap(contains='Open Recovered old reading'); control(failFeed=True)
    command('open','com.cosmicdolphin.app','cosmicdolphin:///','--relaunch','--metro-port','8087')
    s=snap('native-cached-error',contains='Some reading suggestions could not be loaded')
    assert 'Open Recovered old reading' in s and "You're caught up" not in s
    proof('native-cached-error')

def account(key,path="/"):
    d=proof(); uid=d['ids'][key]
    enc=lambda d:base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
    tok=enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':uid,'aud':'authenticated','role':'authenticated','exp':int(time.time())+86400,'iat':int(time.time())})+'.'+enc('fictional-proof-signature')
    command('open','com.cosmicdolphin.app','cosmicdolphin://'+path+'#access_token='+tok+'&refresh_token='+tok,'--metro-port','8087')

def fence():
    home('recovered'); fill('Paste a link or search','https://example.invalid/account-a-private')
    account('b'); s=snap('native-account-b',contains='Open Account B private reading')
    assert 'Recovered old reading' not in s and 'account-a-private' not in s
    proof('native-account-b'); account('a')

def pending_request_fence():
    home('recovered'); control(holdFeed=True)
    command('open','com.cosmicdolphin.app','cosmicdolphin:///','--relaunch','--metro-port','8087')
    snap('native-loading',contains='Feed scope')
    fill('Paste a link or search','https://example.invalid/held-account-a')
    control(holdFeed=False); account('b')
    snap(contains='Open Account B private reading'); control(release=True)
    s=snap('native-held-account-b',contains='Open Account B private reading')
    assert 'Recovered old reading' not in s and 'held-account-a' not in s
    proof('native-held-account-b'); account('a')

def save_fence():
    account('a'); uid=proof()['ids']['a']
    command('open','com.cosmicdolphin.app','cosmicdolphin:///save?url=https%3A%2F%2Fexample.invalid%2Fa-private-form&accountId='+uid,'--metro-port','8087')
    snap('native-active-save-a',contains='a-private-form')
    account('b',path='/save')
    command('open','com.cosmicdolphin.app','cosmicdolphin:///save','--metro-port','8087')
    s=snap('native-save-b',contains='Save')
    assert 'a-private-form' not in s
    proof('native-save-b'); account('a')

def uncached_error():
    control(mode='error'); account('author')
    s=snap('native-uncached-error',contains='Some reading suggestions could not be loaded')
    assert 'Recovered old reading' not in s and "You're caught up" not in s
    proof('native-uncached-error'); control(failFeed=False); account('a')

try:
    check('acknowledged refill and Undo without duplicate',undo)
    check('failed ordinary write restores card and SQL unread',rollback)
    check('pending plus reading',lambda:state('mixed','Open Recovered old reading'))
    check('pending-only processing copy',lambda:state('pending','Your link is being prepared',"You're caught up"))
    check('returning caught-up',lambda:state('empty',"You're caught up"))
    check('first-save onboarding',lambda:state('new','Save your first link.',"You're caught up"))
    check('zero-library public slug navigation',public)
    check('public unavailable without private fallback',unavailable)
    check('same-account cached feed failure retained',cached_error)
    check('account switch clears active private input and cards',fence)
    check('held feed completion fences account switch',pending_request_fence)
    check('active save form fences account switch',save_fence)
    check('uncached initial error never claims exhaustion',uncached_error)
except Exception as error:
    results.append({'case':'failure','passed':False,'error':str(error)})
    (out/'native-results.json').write_text(json.dumps(results,indent=2)); raise
print(json.dumps(results))
