(() => {
  'use strict';
  let rate = 1, current;
  const missing = 'Сәйкес дауыс жоқ. Мәтінді оқыңыз.|Нет подходящего голоса. Доступна расшифровка.|No matching voice. Read the transcript.';
  function stop() {
    current = null;
    window.speechSynthesis?.cancel();
  }
  function controls({t, button, options}) {
    if (!window.speechSynthesis) return t(missing);
    return button('listen', '▶ Тыңдау|▶ Слушать|▶ Play') +
      button('pause', 'Үзіліс|Пауза|Pause') + button('resume', 'Жалғастыру|Продолжить|Resume') +
      button('again', 'Қайталау|Повторить|Replay') + button('stop', '■') +
      '<label>' + t('Жылдамдық|Скорость|Speed') + '<select id="rate">' +
      options([0.75, 1, 1.25, 1.5].map(n => [n, n.toLocaleString(Atlas.lang) + '×']), rate) +
      '</select></label>';
  }
  function play(text, {lang, msg}) {
    stop();
    const voice = speechSynthesis.getVoices().find(v => v.localService &&
      v.lang.toLowerCase().split(/[-_]/)[0] === lang);
    if (!voice) return msg(missing);
    const utter = new SpeechSynthesisUtterance(text);
    current = utter;
    utter.voice = voice;
    utter.lang = voice.lang;
    utter.rate = rate;
    utter.onerror = () => { if (current === utter) msg(missing); };
    utter.onend = () => { if (current === utter) current = null; };
    msg('');
    speechSynthesis.resume();
    speechSynthesis.speak(utter);
  }
  window.audioGuide = {controls, stop, play, speed(value, text) {
    rate = Number(value);
    if (current) play(text, Atlas);
  }};
})();
