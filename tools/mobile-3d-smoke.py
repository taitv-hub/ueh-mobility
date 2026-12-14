"""Run against a local preview: PREVIEW_URL=http://127.0.0.1:4186/trip.html
CHROMIUM_PATH=/path/to/chromium python tools/mobile-3d-smoke.py
Requires Python Playwright. Uses Chromium touch emulation, not a physical device.
"""
import os
from math import dist
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('PREVIEW_URL', 'http://127.0.0.1:4186/trip.html')
SCREENSHOTS = os.environ.get('PREVIEW_SCREENSHOTS')
PAGE = '?from=E302&to=A.201&lang=en'
READY = '.playback[data-scene-ready=true]'
PRESS = '[data-scene-mode="3d"]'
TRACE = """() => {
  document.addEventListener('load', event => {
    if (!event.target.src?.endsWith('/vendor/three.min.js')) return;
    const Original = window.THREE.WebGLRenderer;
    window.THREE.WebGLRenderer = class extends Original {
      constructor(...args) {
        super(...args);
        const render = this.render.bind(this);
        this.render = (scene, camera) => {
          render(scene, camera);
          window.__cameraQA = {
            position: camera.position.toArray(),
            orientation: camera.quaternion.toArray(),
            polygons: this.info.render.triangles
          };
        };
      }
    };
  }, true);
}"""


def new_page(browser, width, trace=False):
    context = browser.new_context(
        viewport={'width': width, 'height': 844}, is_mobile=True,
        has_touch=True, device_scale_factor=2,
    )
    context.route('https://**', lambda route: route.abort())
    if trace:
        context.add_init_script("(" + TRACE + ")()")
    page = context.new_page()
    page.set_default_timeout(6000)
    return context, page


def picture(page, filename):
    if SCREENSHOTS:
        Path(SCREENSHOTS).mkdir(parents=True, exist_ok=True)
        page.locator('.playback').screenshot(path=str(Path(SCREENSHOTS) / filename))


def opening(page):
    page.goto(URL + PAGE, wait_until='domcontentloaded')
    page.locator('[data-action=book]').click()
    expect(page.locator('.indoor-view .indoormap')).to_be_visible()


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_PATH'),
        args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
              '--enable-unsafe-swiftshader'],
    )

    for width in (360, 390):
        context, page = new_page(browser, width, trace=True)
        hits, errors = [], []
        page.on('request', lambda request: hits.append(request.url))
        page.on('pageerror', lambda error: errors.append(str(error)))
        opening(page)
        assert not any('/models/' in x or '/vendor/three.min.js' in x for x in hits)
        page.locator(PRESS).click()
        expect(page.locator(READY)).to_be_visible(timeout=16000)
        expect(page.locator('[data-scene-status]')).to_contain_text('Lightweight Campus E model')
        assert hits.count(next(x for x in hits if x.endswith('/campus-e-lite.glb'))) == 1
        assert any(x.endswith('/meshopt_decoder.js') for x in hits)
        assert not any(x.endswith('.dae.gz') for x in hits)
        sizes = page.evaluate("""() => {
          const canvas = document.querySelector('.playback canvas').getBoundingClientRect();
          const bar = document.querySelector('.scene-view-bar').getBoundingClientRect();
          return {canvasBottom:canvas.bottom, barTop:bar.top, canvasWidth:canvas.width,
            windowWidth:innerWidth, pageWidth:document.documentElement.scrollWidth};
        }""")
        assert sizes['barTop'] >= sizes['canvasBottom'] and sizes['canvasWidth'] >= 310, sizes
        assert sizes['windowWidth'] == sizes['pageWidth'], sizes
        page.locator('[data-cam=overview]').click()
        expect(page.locator('[data-cam=overview]')).to_have_attribute('aria-pressed','true')
        expect(page.locator('[data-cutaway]')).to_be_disabled()
        expect(page.locator('[data-cutaway]')).to_have_attribute('aria-pressed','false')
        page.wait_for_function('window.__cameraQA?.polygons > 5000')
        picture(page, str(width) + '-E.png')

        if width == 360:
            def camera():
                return page.evaluate('window.__cameraQA')

            page.locator('.playback canvas').scroll_into_view_if_needed()
            before = camera()
            bounds = page.locator('.playback canvas').bounding_box()
            x, y = bounds['x'] + bounds['width']*.38, bounds['y'] + 95
            cdp = context.new_cdp_session(page)
            cdp.send('Input.dispatchTouchEvent', {'type':'touchStart',
                'touchPoints':[{'x':x,'y':y,'id':1}]})
            cdp.send('Input.dispatchTouchEvent', {'type':'touchMove',
                'touchPoints':[{'x':x+40,'y':y+10,'id':1}]})
            cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
            page.wait_for_function('(q)=>window.__cameraQA.orientation.some((n,i)=>Math.abs(n-q[i])>.005)',
                arg=before['orientation'])
            before_zoom = camera()
            cdp.send('Input.dispatchTouchEvent', {'type':'touchStart',
                'touchPoints':[{'x':x-12,'y':y,'id':1},{'x':x+12,'y':y,'id':2}]})
            cdp.send('Input.dispatchTouchEvent', {'type':'touchMove',
                'touchPoints':[{'x':x-30,'y':y,'id':1},{'x':x+30,'y':y,'id':2}]})
            cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
            page.wait_for_function('(p)=>window.__cameraQA.position.some((n,i)=>Math.abs(n-p[i])>.05)',
                arg=before_zoom['position'])
            before = camera()
            page.locator('[data-zoom=out]').click()
            page.wait_for_function('(p)=>window.__cameraQA.position.some((n,i)=>Math.abs(n-p[i])>.05)',
                arg=before['position'])

        page.locator('[data-cam=follow]').click()
        expect(page.locator('[data-cutaway]')).to_be_enabled()
        page.locator('[data-scene-mode="2d"]').click()
        expect(page.locator('.indoormap')).to_be_visible()
        page.locator('[data-action=sampleTicket]').click()
        page.locator('[data-action=alight]').click()
        page.locator(PRESS).click()
        expect(page.locator(READY)).to_be_visible(timeout=16000)
        expect(page.locator('[data-scene-status]')).to_contain_text('Campus A model')
        assert any(x.endswith('/campus-a-geometry.json') for x in hits)
        assert not any(x.endswith('/Masterplan_Hien_Trang_M01.glb') for x in hits)
        page.locator('[data-load-glb]').click()
        expect(page.locator('[data-load-glb]')).to_have_attribute('aria-pressed','true',timeout=20000)
        expect(page.locator('[data-cam=overview]')).to_have_attribute('aria-pressed','true')
        expect(page.locator('[data-scene-status]')).to_contain_text('Campus A 3D surroundings')
        assert any(x.endswith('/Masterplan_Hien_Trang_M01.glb') for x in hits)
        picture(page, str(width) + '-A.png')
        page.locator('[data-load-glb]').click()
        expect(page.locator('[data-load-glb]')).to_have_attribute('aria-pressed','false')
        expect(page.locator('h1')).to_contain_text('A.201')
        assert not errors, errors
        context.close()
        print(f'{width}px: actual E (Meshopt) and A / on-demand Masterplan displayed, no overflow.')

    for failed_asset, arrival in [('campus-e-lite.glb', False), ('campus-a-geometry.json', True)]:
        context, page = new_page(browser, 360)
        context.route('**/' + failed_asset, lambda route: route.abort())
        opening(page)
        if arrival:
            page.locator('[data-action=sampleTicket]').click()
            page.locator('[data-action=alight]').click()
        page.locator(PRESS).click()
        expect(page.locator('.notice')).to_have_text('Could not load 3D. The 2D floor plan is shown instead.')
        expect(page.locator('.indoormap')).to_be_visible()
        expect(page.locator('.primary')).to_have_attribute('data-action','arriveDoor' if arrival else 'sampleTicket')
        expect(page.locator('h1')).to_contain_text('A.201')
        context.close()
        print(f'{failed_asset} blocked: 2D and journey state preserved.')

    browser.close()
