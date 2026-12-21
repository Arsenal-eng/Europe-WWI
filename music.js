(()=> {
 const tracks = [
  {
   title: 'Прощание славянки',
   subtitle: 'Марш Василия Агапкина • 1912',
   url: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Farewell_of_Slavianka.ogg'
  },
  {
   title: 'Интернационал',
   subtitle: 'Гимн РСФСР в 1918–1943 годах • инструментальная запись 1977 года',
   url: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/The_Internationale_%281977_instrumental%29.ogg'
  },
  {
   title: 'Шуми Марица',
   subtitle: 'Болгарский национальный марш • современная оркестровая версия CC0',
   url: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/%22Shumi_Maritsa%21%22_Orchestral_Instrumental_version.ogg'
  },
  {
   title: 'My, Pierwsza Brygada',
   subtitle: 'Польская легионерская песня • архивное исполнение Станислава Ратольда, до 1926 года',
   url: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Stanis%C5%82aw_Ratold_-_My_pierwsza_brygada.ogg'
  }
 ];
 const style = document.createElement('style');
 style.textContent = `
 #wwi-music-player{position:fixed;z-index:1200;right:14px;bottom:14px;width:min(310px,calc(100vw - 28px));background:#17232df2;border:1px solid #536575;box-shadow:0 3px 14px #0008;color:#e8e4d8;padding:10px 12px;font:12px Arial,sans-serif}
 #wwi-music-player .music-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
 #wwi-music-player .music-title{font-weight:bold;color:#e7c77f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 #wwi-music-player .music-sub{color:#9eabb0;font-size:10px;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 #wwi-music-player .music-controls{display:flex;align-items:center;gap:7px;margin-top:9px}
 #wwi-music-player button{background:#243541;border:1px solid #536575;color:#e8e4d8;padding:6px 9px;cursor:pointer}
 #wwi-music-player button:hover{border-color:#c7a86a;color:#e7c77f}
 #wwi-music-player input{min-width:0;accent-color:#c7a86a}
 #wwi-music-player .music-volume{width:72px}
 #wwi-music-player .music-status{margin-left:auto;color:#9eabb0;font-size:10px}
 @media(max-width:760px){#wwi-music-player{right:8px;bottom:8px;width:min(270px,calc(100vw - 16px));padding:8px 10px}}
 `;
 document.head.appendChild(style);
 const box = document.createElement('section');
 box.id = 'wwi-music-player';
 box.setAttribute('aria-label','Фоновая музыка');
 box.innerHTML = '<div class="music-top"><div style="min-width:0"><div class="music-title" id="wwi-track-title">Музыка EUROPE 1914</div><div class="music-sub" id="wwi-track-sub">Четыре исторические композиции в ротации</div></div><span aria-hidden="true">♫</span></div><div class="music-controls"><button id="wwi-music-toggle" type="button">▶ Играть</button><button id="wwi-music-next" type="button" aria-label="Следующая композиция">⏭</button><label style="display:flex;align-items:center;gap:4px;color:#9eabb0">Громкость <input class="music-volume" id="wwi-music-volume" type="range" min="0" max="1" step="0.05" value="0.35"></label><span class="music-status" id="wwi-music-status">Выключено</span></div>';
 document.body.appendChild(box);
 const audio = new Audio();
 audio.preload = 'none';
 audio.volume = 0.35;
 let index = 0, playing = false, failed = 0;
 const title = box.querySelector('#wwi-track-title');
 const subtitle = box.querySelector('#wwi-track-sub');
 const toggle = box.querySelector('#wwi-music-toggle');
 const status = box.querySelector('#wwi-music-status');
 const showTrack = () => { title.textContent = tracks[index].title; subtitle.textContent = tracks[index].subtitle; };
 const loadTrack = () => { audio.src = tracks[index].url; showTrack(); };
 const play = async () => {
  try {
   if (!audio.src) loadTrack();
   await audio.play();
   failed = 0;
   playing = true; toggle.textContent = 'Ⅱ Пауза'; status.textContent = 'Играет';
  } catch (error) {
   playing = false; toggle.textContent = '▶ Играть'; status.textContent = 'Нажми для запуска';
  }
 };
 const next = async () => { index = (index + 1) % tracks.length; loadTrack(); if (playing) await play(); };
 toggle.addEventListener('click', async () => {
  if (playing) { audio.pause(); playing = false; toggle.textContent = '▶ Играть'; status.textContent = 'Пауза'; }
  else await play();
 });
 box.querySelector('#wwi-music-next').addEventListener('click', next);
 box.querySelector('#wwi-music-volume').addEventListener('input', event => { audio.volume = Number(event.target.value); });
 audio.addEventListener('ended', next);
 audio.addEventListener('error', () => {
  if (++failed <= tracks.length) { index = (index + 1) % tracks.length; loadTrack(); if (playing) play(); }
  else { playing = false; toggle.textContent = '▶ Играть'; status.textContent = 'Аудио недоступно'; }
 });
 showTrack();
})();