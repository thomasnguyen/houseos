import subprocess, sys, json, time
from playwright.sync_api import sync_playwright
NM = sys.argv[1]; OUT = sys.argv[2]
srv = subprocess.Popen(['node', 'server.js'], env={'PORT': '8799', 'PATH': '/usr/bin:/usr/local/bin:/opt/node22/bin:' + __import__('os').environ['PATH']})
time.sleep(1)
def cdn(r):
    p = r.request.url.split('three@0.160.0')[1]; r.fulfill(path=NM + '/three' + p, content_type='text/javascript')
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'])
    errs = []
    def page(w, h, scheme='light'):
        c = b.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme, has_touch=w < 700); g = c.new_page()
        g.on('pageerror', lambda e: errs.append(str(e))); g.route('**/three@0.160.0/**', cdn); g.route('**/fonts.g*/**', lambda r: r.abort())
        g.goto('http://localhost:8799/workbench.html'); g.wait_for_timeout(2500); return g
    g = page(390, 844); g.screenshot(path=OUT + '/1.png')
    g.click('#run'); g.wait_for_selector('[data-opt="1"]', timeout=30000); g.wait_for_timeout(1500); g.screenshot(path=OUT + '/2.png')
    g.evaluate("document.querySelector('#baslide').value=0;document.querySelector('#baslide').oninput()"); g.wait_for_timeout(900); g.locator('#stage').screenshot(path=OUT+'/5.png')
    g.click('[data-t=shop]'); print(g.inner_text('#shop')[:500])
    g.click('[data-t=arrange]'); g.click('#vplan'); g.wait_for_timeout(300)
    it = g.locator('.it', has_text='Sofa').first; bb = it.bounding_box(); x, y = bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2
    g.mouse.move(x, y); g.mouse.down(); g.mouse.move(x - 25, y + 20, steps=6); g.mouse.up(); g.wait_for_timeout(300); g.screenshot(path=OUT + '/3.png')
    print('selected:', g.inner_text('#sel h2'), '| swaps:', g.locator('[data-swap]').count(), '| undo enabled:', g.is_enabled('#undo'))
    if g.locator('[data-swap]').count(): g.locator('[data-swap]').first.click(); print('swapped to:', g.inner_text('#sel h2'))
    g.click('[data-a=l]'); g.click('[data-a=lock]'); g.click('#undo'); g.click('#undo'); g.click('#redo'); g.click('#units')
    print('sideways overflow:', g.evaluate('document.documentElement.scrollWidth-innerWidth'))
    g.select_option('#room', label='Main bedroom'); g.wait_for_timeout(900); g.click('#v3d'); g.wait_for_timeout(900); g.screenshot(path=OUT + '/7.png'); g.click('[data-t=shop]'); print('list survives room change:', 'Total' in g.inner_text('#shop'))
    g.reload(); g.wait_for_timeout(2000); print('after reload:', g.evaluate("document.querySelector('#room').selectedOptions[0].text"))
    g.select_option('#room', label='Upstairs bathroom'); g.click('#v3d'); g.wait_for_timeout(1200); g.screenshot(path=OUT + '/8.png')
    print('scan bridge:', g.evaluate("fetch('sample-scan.json').then(r=>r.text()).then(t=>receiveScan(t))"), g.evaluate("receiveScan('{}')"), g.inner_text('#scannote'))
    d = page(1280, 800, 'dark'); d.click('[data-t=arrange]'); d.screenshot(path=OUT + '/4.png')
    # tap a piece in 3D
    d.mouse.click(440, 470); d.wait_for_timeout(500); print('3D tap:', d.inner_text('#sel h2'))
    print('errors:', errs)
finally: srv.kill()
