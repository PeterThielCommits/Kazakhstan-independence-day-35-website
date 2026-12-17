"""Keyboard route, translation continuity, forced colors and reduced motion."""
from playwright.sync_api import sync_playwright, expect
import os
import shutil

url = os.getenv('BASE_URL','http://127.0.0.1:8000/')
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which('chromium'), args=['--disable-webgl'])
    ctx = browser.new_context(viewport=dict(width=320,height=740), reduced_motion='reduce')
    p = ctx.new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(url)
    p.keyboard.press('Tab')
    expect(p.locator('.skip')).to_be_focused()
    p.keyboard.press('Enter')
    p.wait_for_url('**/#main')
    p.wait_for_selector('#study-start')
    p.wait_for_function('!!navigator.serviceWorker.controller')
    assert p.evaluate("foldSearch('ӘҒҚҢӨҰҮҺІ')==='агкноуухи'")
    def enter(selector, key='Enter'):
        control = p.locator(selector).first
        control.focus()
        expect(control).to_be_focused()
        p.keyboard.press(key)
    def step(i):
        enter(f'#study nav [data-value="{i}"]')
        expect(p.locator('#study nav [aria-current=step]')).to_have_attribute('data-value',str(i))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'), i
    enter('#study [data-do=answer][data-value="2"]')
    p.wait_for_selector('#study .result')
    for i in range(1,4):
        step(i)
    enter('#study [data-do=plus]')
    p.wait_for_selector('.geo g[transform*="scale(1.5)"]')
    enter('#study [data-field=lang]', 'ArrowDown')
    p.wait_for_selector('#study[lang=ru]')
    assert p.locator('.geo g[transform*="scale(1.5)"]').count()==2
    for i in range(4,7):
        step(i)
    for field in ('verdict][value="1"', 'ref][value="0"', 'ref][value="1"'):
        enter('#case [name='+field+']','Space')
    enter('#case textarea','End')
    p.keyboard.insert_text('Ақмола 1997 → Астана 1998')
    enter('#study [data-field=lang]', 'ArrowDown')
    p.wait_for_selector('#study[lang=en]')
    expect(p.locator('#case textarea')).to_have_value('Ақмола 1997 → Астана 1998')
    enter('#case .primary')
    p.wait_for_selector('#study blockquote')
    enter('#study [data-do=review]')
    enter('#study [data-do=answer][data-value="0"]')
    expect(p.locator('#study .result')).to_contain_text('Correct')
    p.set_viewport_size(dict(width=640,height=900))
    p.add_style_tag(content='html { zoom: 2 }')
    for i in (1,2,3,4,5,6,7):
        step(i)
    p.emulate_media(forced_colors='active')
    enter('[data-tool=museum]')
    p.wait_for_selector('#object')
    assert p.evaluate('Atlas.dlg.scrollWidth<=Atlas.dlg.clientWidth+1')
    p.screenshot(path='/tmp/museum-contrast.png')
    if p.evaluate("'speechSynthesis' in window"):
        p.evaluate('speechSynthesis.getVoices=()=>[]')
        enter('[data-do=listen]')
        expect(p.locator('dialog.atlas [role=status]')).to_contain_text('дауыс')
        # Stub device voices to test selection and controls without sending audio.
        p.evaluate('''() => {
          window.spoken=[];
          window.SpeechSynthesisUtterance=class {};
          speechSynthesis.getVoices=()=>[
            {lang:'kk-KZ',localService:false},{lang:'en-US',localService:true},
            {lang:'kk-KZ',localService:true}];
          for(const k of ['pause','resume','cancel']) speechSynthesis[k]=()=>spoken.push(k);
          speechSynthesis.speak=u=>spoken.push([u.lang,u.rate,u.voice.localService]);
        }''')
        enter('[data-do=listen]')
        enter('[data-do=pause]')
        enter('[data-do=resume]')
        enter('#rate','ArrowDown')
        enter('[data-do=again]')
        assert p.evaluate("spoken.filter(Array.isArray)") == [['kk-KZ',1,True],['kk-KZ',1.25,True],['kk-KZ',1.25,True]]
        enter('dialog.atlas header select','ArrowDown')
        expect(p.locator('dialog.atlas')).to_have_attribute('lang','ru')
        assert p.evaluate("spoken.at(-1)") == 'cancel'
    p.keyboard.press('Escape')
    expect(p.locator('[data-tool=museum]')).to_be_focused()
    p.emulate_media(forced_colors='none')
    p.goto(url+'ru.html#e-1997-12-10')
    p.fill('#q','АКМОЛ')
    expect(p.locator('#e-1997-12-10')).to_be_visible()
    enter('#quiz input[name=q1][data-choice=a1991]','Space')
    enter('[data-language][lang=en]')
    expect(p.locator('#quiz input[name=q1][data-choice=a1991]')).to_be_checked()
    enter('#quiz .q__check')
    expect(p.locator('.q__fb').first).to_contain_text('Correct')
    enter('[data-language][lang=kk]')
    expect(p.locator('.q__fb').first).to_contain_text('Дұрыс')
    p.goto(url+'en.html')
    enter('a[href$="#tour-start"]')
    expect(p.locator('#tour-step')).to_contain_text('Guided tour')
    p.keyboard.press('Escape')
    expect(p.locator('#tour-start')).to_be_focused()
    assert not errors, errors
    print('Keyboard, 320px, zoom, map, draft, quiz and tour OK')
    browser.close()
