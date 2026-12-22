# Checks the Claude path with a stand-in for Claude, plus photo upload and GLB catalog models.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
NM, OUT = sys.argv[1:3]; srv = subprocess.Popen(['node', 'server.js'], env={**os.environ, 'PORT': '8798'}); time.sleep(1)
FAKE = """window.claude={use:async n=>{if(n!=='sample')return null;const f=async(p,o)=>{(window.calls=window.calls||[]).push([p.length,(o.images||[]).length]);if(/show one room/.test(p))return{text:JSON.stringify({poly:[[0,0],[4,0],[4,3.4],[0,3.4]],openings:[{type:'door',edge:2,start:.3,width:.8}],items:[{type:'sofa',name:'Green sofa',x:2,z:.5,rot:0,w:1.9,d:.9,h:.8,color:'#4d7a5a'}]})};
return{text:JSON.stringify({options:[{title:'Test <b>plan</b>',summary:'Fine.',add:[{sku:'RG-121',x:2,z:1.7,rot:0,why:'Soft underfoot'},{sku:'AC-202',x:3.3,z:2,rot:270,why:'Extra seat'}]}]})}};f.limits=async()=>({images:true});return f}};"""
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'])
    g = b.new_page(viewport={'width': 390, 'height': 844}); errs = []; g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: errs.append(m.text) if m.type == 'warning' and 'Model' in m.text else None)
    g.add_init_script(FAKE); g.route('**/fonts.g*/**', lambda r: r.abort())
    g.route('**/three@0.160.0/**', lambda r: r.fulfill(path=NM + '/three' + r.request.url.split('three@0.160.0')[1], content_type='text/javascript'))
    g.goto('http://localhost:8798/workbench.html'); g.wait_for_timeout(2000)
    glb = g.evaluate("""async()=>{const T=await import('three'),{GLTFExporter}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/exporters/GLTFExporter.js');const m=new T.Mesh(new T.ConeGeometry(50,90,24),new T.MeshStandardMaterial({color:'#e0208a'}));const a=await new GLTFExporter().parseAsync(m,{binary:true});return [...new Uint8Array(a)]}""")
    hits = []; g.route('**/models/x.glb', lambda r: (hits.append(1), r.fulfill(body=bytes(glb), content_type='model/gltf-binary')))
    g.click('[data-t=scan]'); g.set_input_files('#media', OUT + '/1.png'); g.wait_for_selector('#fixscale:not([hidden])'); print(g.inner_text('#scannote'))
    g.select_option('#wallpick', '0'); g.fill('#walllen', "16' 5"); g.click('#wallset'); print(g.inner_text('#wallpick option:first-child'))
    cat = g.evaluate("fetch('catalog.json').then(r=>r.json())"); [i.update(model='models/x.glb') for i in cat['items'] if i['sku'] == 'AC-202']
    import json; g.set_input_files('#catfile', {'name': 'c.json', 'mimeType': 'application/json', 'buffer': json.dumps(cat).encode()}); g.wait_for_timeout(300); print(g.inner_text('#scannote'))
    g.click('[data-t=makeover]'); g.click('#run'); g.wait_for_selector('[data-opt="0"]'); g.wait_for_timeout(1500); print(g.inner_text('#opts h3'), g.evaluate('calls'), 'glb:', len(hits), 'errors:', errs)
    g.screenshot(path=OUT + '/6.png')
finally: srv.kill()
