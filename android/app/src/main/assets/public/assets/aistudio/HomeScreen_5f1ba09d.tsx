import React, { useState } from 'react';
import { top, nav, serif, sans, wizard, plate } from './homeAssets';
import { hizli } from './ghosts';
import * as G from './newGhosts';

export type Difficulty = 'KOLAY' | 'NORMAL' | 'USTA';

const LEVELS: { id: Difficulty; short: string; c: string; info: string }[] = [
  { id: 'KOLAY', short: 'Yavaş & Rahat', c: '#a6e86a', info: 'Sakin tempo, daha az hayalet. Rahatça alış.' },
  { id: 'NORMAL', short: 'Dengeli Tempo', c: '#ffc963', info: 'Varsayılan dengeli oyun deneyimi. Dengeli hayalet akışı ve kararlı tempo artışı.' },
  { id: 'USTA', short: 'Yoğun & Hızlı', c: '#2fe3ee', info: 'Yoğun hayalet akışı ve hızlı tempo. Ustalar için.' },
];

// Her zorlukta sahneye kim çıkacak: karakter eklemek/çıkarmak için yalnızca bu listeleri düzenle.
const CAST: string[][] = [
  // KOLAY (8): sevimliler
  [G.bulut, G.gokkusagi, G.mantar, G.uykucu, G.seker, G.kitapli, G.balon, G.yonca],
  // NORMAL (16)
  [G.dedektif, G.asci, G.korsan, G.sihirbaz, G.robot, G.buzlu, G.muzisyen, G.balkabagi,
    G.bulut, G.gokkusagi, G.mantar, G.astronot, G.kitapli, G.denizci, G.hediye, G.mumya],
  // USTA (26): sert karakterler önde
  [G.ninja, G.sovalye, G.hirsiz, G.robot, G.korsan, G.mumya, G.sarkici, G.sporcu, G.sihirbaz, G.buzlu,
    G.dedektif, G.uzayli, G.bilim, G.kaktus, G.korkak, G.astronot, G.asci, G.dogal, G.ressam, G.kar,
    G.balkabagi, G.mantar, G.denizci, G.muzisyen, hizli, G.hediye],
];

// Sahnedeki yerler: [soldan %, üstten %, genişlik %]
const SLOTS: [number, number, number][] = [
  [2, 16, 21], [77, 14, 21], [20, 0, 18], [62, 0, 18], [0, 44, 20], [79, 42, 21], [41, -3, 17], [78, 65, 19],
  [1, 67, 19], [16, 28, 17], [68, 28, 17], [0, -2, 18], [82, -2, 18], [30, 12, 15], [55, 12, 15], [15, 55, 16],
  [69, 54, 16], [-3, 29, 16], [87, 29, 16], [31, -6, 13], [57, -6, 13], [14, 74, 17], [68, 76, 17], [43, 10, 14],
  [12, 12, 13], [76, 2, 13],
];
// Ölçüler 1080 birimlik genişliğe göre. Hayaletler asanın ucundan çıkar ve oraya döner.
const STAFF = { x: 300, y: 959 };
const summon = (x: number, y: number, w: number) =>
  ({ '--dx': `${(STAFF.x - (x + w / 2) * 10.8) / 10.8}cqw`, '--dy': `${(STAFF.y - (680 + y * 8.8 + w * 6.7)) / 10.8}cqw` });

// Görsel üzerindeki konum (ekran görüntüsünün 1080 px genişliğine göre)
const at = (x: number, y: number, w: number, h: number, H: number): React.CSSProperties =>
  ({ left: `${x / 10.8}%`, top: `${(y / H) * 100}%`, width: `${w / 10.8}%`, height: `${(h / H) * 100}%` });

type Props = {
  name: string; level: number; coins: number; gems: number; muted: boolean; offerCount: number; difficulty: Difficulty;
  onDifficulty(d: Difficulty): void; onStart(): void; onRanking(): void; onToggleSound(): void; onSettings(): void;
  onAddCoins(): void; onAddGems(): void; onShop(): void; onBook(): void; onChest(): void; onOffers(): void; onHelp(): void; onTitle?(): void;
};

export default function HomeScreen(p: Props) {
  const [leaving, setLeaving] = useState(false);
  const rank = LEVELS.findIndex((l) => l.id === p.difficulty);
  const mood = LEVELS[rank];
  const start = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => { p.onStart(); setLeaving(false); }, 600);
  };
  const hot = (label: string, fn: (() => void) | undefined, box: React.CSSProperties) => (
    <button className="sw-hot" aria-label={label} onClick={fn} style={box} />
  );
  return (
    <div className="sw"><div className={`sw-root lv${rank}`} style={{ '--sw-c': mood.c } as React.CSSProperties}>
      <style dangerouslySetInnerHTML={{ __html: css }} />

      <div className="sw-scene">
        <img className="sw-plate" src={plate} alt="Swamp Ghost" />
        <div className="sw-tint" />
        <i className="sw-glow sw-lan sw-l1" /><i className="sw-glow sw-lan sw-l2" />
        {CAST.map((cast, level) => (
          <div key={level} className={`sw-horde sw-h${level}${level === rank ? ' on' : ''}`} aria-hidden="true">
            {cast.map((src, n) => {
              const [x, y, w] = SLOTS[n];
              return (
                <div key={n} className="sw-ghost" style={{ left: `${x}%`, top: `${(680 + y * 8.8) / 10.8}cqw`, width: `${w}%`, zIndex: Math.round(w), '--n': n, ...summon(x, y, w) } as React.CSSProperties}>
                  <img src={src} alt="" style={{ animationDelay: `-${(n * 0.7) % 3}s` }} />
                </div>
              );
            })}
          </div>
        ))}
        <div className="sw-wizard">
          <img src={wizard} alt="" />
          <i key={p.difficulty} className="sw-wave" />
          <i className="sw-glow sw-staff" /><i className="sw-glow sw-e1" /><i className="sw-glow sw-e2" /><i className="sw-glow sw-lamp" />
        </div>
        {Array.from({ length: 22 }, (_, i) => (
          <i key={i} className="sw-fly" style={{ left: `${(i * 37 + 7) % 97}%`, top: `${20 + ((i * 53) % 62)}%`, animationDelay: `-${(i % 9) * 0.5}s` }} />
        ))}
      </div>

      <div className={`sw-storm${rank === 2 ? ' on' : ''}`}>
        <div className="sw-rain" /><div className="sw-flash" />
        {[0, 1].map((n) => <img key={n} className="sw-dash" src={hizli} alt="" style={{ top: `${[30, 50][n]}%`, animationDelay: `${n * 1.3}s` }} />)}
        <div className="sw-rage" />
      </div>

      <header className="sw-top">
        <img src={top} alt="" />
        <span className="sw-name">{p.name}</span>
        <span className="sw-num" style={{ left: `${633 / 10.8}%` }}>{p.coins}</span>
        <span className="sw-num" style={{ left: `${777 / 10.8}%` }}>{p.gems}</span>
        <span className="sw-level">{p.level}</span>
        {hot('Sıralama', p.onRanking, at(182, 90, 170, 44, 200))}
        {hot('Altın ekle', p.onAddCoins, at(563, 30, 140, 60, 200))}
        {hot('Elmas ekle', p.onAddGems, at(714, 30, 126, 60, 200))}
        {hot(p.muted ? 'Sesi aç' : 'Sesi kapat', p.onToggleSound, at(852, 20, 92, 100, 200))}
        {hot('Ayarlar', p.onSettings, at(962, 20, 102, 100, 200))}
        {hot('Swamp Ghost menüsü', p.onTitle, at(376, 130, 326, 64, 200))}
        {p.muted && <i className="sw-mute" />}
      </header>

      <div className="sw-bottom">
        <section className="sw-panel">
          <h2>ZORLUK SEVİYESİ</h2>
          <div className="sw-cards" role="radiogroup" aria-label="Zorluk seviyesi">
            {LEVELS.map((l, n) => (
              <button key={l.id} role="radio" aria-checked={n === rank} className={n === rank ? 'on' : ''} style={{ '--own': l.c } as React.CSSProperties} onClick={() => p.onDifficulty(l.id)}>
                <span className="sw-pips">{Array.from({ length: n + 1 }, (_, k) => <i key={k} />)}</span>
                <b>{l.id}</b>
                <small>{l.short}</small>
                {n === rank && <em>SEÇİLDİ</em>}
              </button>
            ))}
          </div>
          <p key={p.difficulty}>{mood.info}</p>
        </section>
        <button className="sw-start" onClick={start}><i>▶</i>BAŞLAT ({p.difficulty})</button>
        <nav className="sw-nav">
          <img src={nav} alt="" />
          {hot('Hayalet Dükkânı', p.onShop, at(40, 10, 310, 160, 180))}
          {hot('Kitap', p.onBook, at(378, 30, 160, 130, 180))}
          {hot('Sandık', p.onChest, at(555, 30, 150, 130, 180))}
          {hot('Fırsatlar', p.onOffers, at(728, 30, 150, 130, 180))}
          {hot('Yardım', p.onHelp, at(900, 30, 140, 140, 180))}
          {p.offerCount > 0 && <span className="sw-badge">{p.offerCount}</span>}
        </nav>
      </div>
      {leaving && <div className="sw-portal" />}
    </div></div>
  );
}

const css = `
@property --sw-c{syntax:'<color>';inherits:true;initial-value:#ffc963}
@font-face{font-family:SwSerif;src:url(${serif})}
@font-face{font-family:SwSans;src:url(${sans})}
.sw{position:fixed;inset:0;background:#0d0a18;display:flex;justify-content:center}
.sw-root{transition:--sw-c .8s ease;position:relative;width:100%;max-width:min(480px,50vh);height:100%;overflow:hidden;container-type:inline-size;color:#fff3cf;font-family:SwSans,system-ui,sans-serif;font-weight:700;user-select:none}
.sw *{box-sizing:border-box;margin:0;padding:0}
.sw button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.sw-scene{position:absolute;inset:0;overflow:hidden;z-index:0;isolation:isolate;pointer-events:none}
.sw-scene i{position:absolute;pointer-events:none}
.sw-scene{background:#061a1c}
.sw-plate{position:absolute;left:0;top:18.1cqw;width:100%;display:block;-webkit-mask-image:linear-gradient(#000 92%,transparent);mask-image:linear-gradient(#000 92%,transparent)}
.sw-tint{position:absolute;inset:0;background:radial-gradient(ellipse 85% 45% at 50% 55%,var(--sw-c),transparent);mix-blend-mode:soft-light;opacity:.55}
.lv1 .sw-tint{opacity:.3}
.sw-glow{aspect-ratio:1;border-radius:50%;translate:-50% -50%;background:radial-gradient(circle,#fff 0,var(--sw-c) 18%,transparent 68%);mix-blend-mode:screen;animation:sw-pulse 2.6s ease-in-out infinite}
.sw-lan{width:24%;top:32cqw;animation-duration:3.4s}.sw-l1{left:15.5%}.sw-l2{left:85%;animation-delay:-1.7s}
.sw-wizard{position:absolute;z-index:30;left:15%;top:77.3cqw;width:75.6%;aspect-ratio:860/868}
.sw-wizard img{width:100%;height:100%;display:block;filter:drop-shadow(0 0 14px #000a);-webkit-mask-image:linear-gradient(#000 78%,transparent 99%);mask-image:linear-gradient(#000 78%,transparent 99%)}
.sw-staff{left:16.9%;top:15%;width:42%}
.sw-e1,.sw-e2{top:21.4%;width:9%}.sw-e1{left:41.3%}.sw-e2{left:48%}
.sw-lamp{left:65.7%;top:80.6%;width:44%;animation-delay:-1.2s}
.lv1 .sw-glow{animation-duration:1.9s}.lv2 .sw-glow{animation-duration:.8s}
.lv2 .sw-e1,.lv2 .sw-e2{width:15%}
.sw-wave{left:16.9%;top:15%;width:20%;aspect-ratio:1;translate:-50% -50%;border-radius:50%;border:1.2cqw solid var(--sw-c);box-shadow:0 0 30px var(--sw-c),inset 0 0 30px var(--sw-c);animation:sw-wave 1s ease-out both}
.sw-fly{width:5px;height:5px;border-radius:50%;background:#fff;box-shadow:0 0 9px 4px var(--sw-c);animation:sw-fly 4.5s ease-in-out infinite}
.lv1 .sw-fly{animation-duration:3s}.lv2 .sw-fly{animation-duration:1.4s}
.sw-horde{visibility:hidden;transition:visibility 0s .6s}
.sw-horde.on{visibility:visible;transition:visibility 0s}
.sw-ghost{position:absolute;opacity:0;transform:translate(var(--dx),var(--dy)) scale(.05) rotate(-200deg);transition:transform .45s cubic-bezier(.5,0,.8,.4),opacity .45s ease-in}
.sw-horde.on .sw-ghost{opacity:1;transform:none;transition:transform .8s cubic-bezier(.2,1.3,.4,1) calc(.35s + var(--n) * .03s),opacity .3s ease calc(.35s + var(--n) * .03s)}
.sw-ghost img{display:block;width:100%;filter:drop-shadow(0 0 7px var(--sw-c));animation:sw-hover 4s ease-in-out infinite}
.sw-h1 .sw-ghost img{animation-duration:2.6s}
.sw-h2 .sw-ghost img{animation:sw-frenzy .9s ease-in-out infinite}
.lv2 .sw-scene{animation:sw-shake 5s infinite}
.sw-storm{position:absolute;inset:0;overflow:hidden;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .9s,visibility 0s .9s}
.sw-storm.on{opacity:1;visibility:visible;transition:opacity .9s}
.sw-rain{position:absolute;inset:-40%;rotate:16deg;background:repeating-linear-gradient(90deg,transparent 0 23px,#c8f6ff38 23px 24px,transparent 24px 41px);-webkit-mask-image:repeating-linear-gradient(#000 0 40px,transparent 40px 110px);mask-image:repeating-linear-gradient(#000 0 40px,transparent 40px 110px);animation:sw-rain .35s linear infinite}
.sw-flash{position:absolute;inset:0;background:#d8fbff;opacity:0;animation:sw-flash 5s infinite}
.sw-dash{position:absolute;left:0;width:19%;filter:drop-shadow(-18px 0 4px #2fe3ee99);animation:sw-dash 2.6s cubic-bezier(.5,0,.5,1) infinite both}
.sw-rage{position:absolute;inset:0;box-shadow:inset 0 0 60px 14px #046a80;animation:sw-pulse2 .9s ease-in-out infinite}
.sw-top{position:absolute;left:0;top:0;width:100%;aspect-ratio:1080/200;z-index:4}
.sw-top>img,.sw-nav>img{width:100%;height:100%;display:block}
.sw-top span{position:absolute;white-space:nowrap;text-shadow:0 1px 3px #000}
.sw-name{left:16.9%;top:29%;translate:0 -50%;font-size:2.9cqw;max-width:17%;overflow:hidden}
.sw-num{top:30%;translate:-50% -50%;font-size:3.3cqw}
.sw-level{left:14%;top:67.5%;translate:-50% -50%;font-size:3cqw}
.sw-mute{position:absolute;left:83%;top:34%;width:.8cqw;height:7cqw;background:#ff5a6e;border-radius:4px;rotate:-45deg;translate:4cqw -1cqw;pointer-events:none}
.sw .sw-hot{position:absolute;border-radius:14px}
.sw .sw-hot:active{background:#ffffff33}
.sw-bottom{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;flex-direction:column;align-items:center}
.sw-panel{position:relative;width:91%;padding:3.4cqw 2cqw 1.6cqw!important;background:linear-gradient(#2e1650f2,#190c30f7);border:.55cqw solid #e0a849;border-radius:4cqw;box-shadow:0 0 0 2px #3b1e0e,0 8px 20px #000a}
.sw-panel h2{position:absolute;left:50%;top:0;translate:-50% -55%;white-space:nowrap;font:700 3.3cqw SwSerif,serif;letter-spacing:.22em;color:#ffe58a;background:#2b1150;border:.35cqw solid #e0a849;border-radius:9cqw;padding:.8cqw 2.6cqw!important}
.sw-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:1.8cqw}
.sw .sw-cards button{position:relative;display:flex;flex-direction:column;align-items:center;gap:.4cqw;padding:1cqw 0 2.2cqw;border-radius:3cqw;border:.5cqw solid #5d3b86;background:linear-gradient(#321a52,#21103a);transition:.3s cubic-bezier(.2,1.6,.4,1)}
.sw-cards b{font:700 4.2cqw/1.1 SwSerif,serif;letter-spacing:.05em}
.sw-cards small{font-size:2.5cqw;color:#cdb8f0}
.sw-pips{display:flex;gap:1cqw;height:2.2cqw}
.sw-pips i{width:1.5cqw;height:2.1cqw;background:var(--own);border-radius:50% 50% 50% 50%/65% 65% 38% 38%;box-shadow:0 0 6px var(--own);animation:sw-flicker .9s ease-in-out infinite}
.sw .sw-cards button.on{border-color:#ffdc55;background:linear-gradient(#6b33ab,#3a1668);box-shadow:0 0 16px 3px color-mix(in srgb,var(--own) 70%,transparent);transform:translateY(-1cqw)}
.sw-cards .on b{color:#ffe98a}.sw-cards .on small{color:#fff}
.sw-cards em{position:absolute;bottom:0;translate:0 50%;font-style:normal;font-size:2.6cqw;background:linear-gradient(#f4a31c,#b65a06);border:.3cqw solid #ffe08a;border-radius:9cqw;padding:0 2.6cqw!important}
.sw-panel p{margin-top:2.6cqw!important;min-height:6.6cqw;display:grid;place-items:center;text-align:center;font-size:2.45cqw;line-height:1.25;border:1px solid #7a5540;border-radius:2.6cqw;background:#120926;padding:.6cqw 2cqw!important;animation:sw-fade .4s both}
.sw .sw-start{position:relative;overflow:hidden;width:74%;height:11cqw;margin:1.6cqw 0 1.2cqw;display:flex;align-items:center;justify-content:center;gap:3cqw;font:700 4.8cqw SwSerif,serif;letter-spacing:.08em;border:.7cqw solid #ffcb2e;border-radius:9cqw;background:linear-gradient(#7f3fe0,#4a1b9a);box-shadow:inset 0 3px 0 #ffffff40,0 5px 12px #000a;animation:sw-glow 1.7s ease-in-out infinite}
.lv2 .sw-start{animation-duration:.8s}
.sw-start i{width:7.4cqw;height:7.4cqw;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:3.4cqw;color:#4a1b05;background:radial-gradient(circle at 40% 30%,#fff1a8,#f29a14)}
.sw-start:after{content:'';position:absolute;top:0;bottom:0;left:-30%;width:16%;transform:skewX(-22deg);background:#ffffff45;animation:sw-shine 3s infinite}
.sw .sw-start:active,.sw .sw-cards button:active{scale:.95}
.sw-nav{position:relative;width:100%;aspect-ratio:1080/180}
.sw-badge{position:absolute;left:77.6%;top:28%;translate:-50% -50%;width:5.6cqw;height:5.6cqw;border-radius:50%;display:grid;place-items:center;background:#d92f36;border:.4cqw solid #ffe2a8;font-size:3.2cqw;animation:sw-hover 1.6s ease-in-out infinite}
.sw-portal{position:absolute;left:50%;bottom:30cqw;width:20px;height:20px;border-radius:50%;z-index:9;background:radial-gradient(circle,#fff,var(--sw-c) 45%,#2b1150);animation:sw-portal .6s ease-in forwards}
@keyframes sw-wave{from{opacity:1;scale:.2}to{opacity:0;scale:7}}
@keyframes sw-fade{from{opacity:0}}
@keyframes sw-pulse{50%{scale:.8;filter:brightness(.65)}}
@keyframes sw-pulse2{50%{opacity:.35}}
@keyframes sw-fly{50%{translate:12px -22px;opacity:.25}}
@keyframes sw-spawn{from{opacity:0;scale:.2}}
@keyframes sw-hover{50%{translate:0 -7px}}
@keyframes sw-frenzy{25%{translate:3px -6px;rotate:5deg}75%{translate:-3px 4px;rotate:-5deg}}
@keyframes sw-shake{0%,70%,79%,100%{translate:0}72%{translate:-5px 3px}74%{translate:5px -3px}76%{translate:-3px 1px}}
@keyframes sw-rain{to{translate:0 110px}}
@keyframes sw-flash{0%,69%,73%,100%{opacity:0}70%{opacity:.5}72%{opacity:.28}}
@keyframes sw-dash{0%{translate:-150px 30px}55%,100%{translate:600px -60px}}
@keyframes sw-flicker{50%{scale:.85 1.2}}
@keyframes sw-glow{50%{box-shadow:inset 0 3px 0 #ffffff40,0 0 22px 7px #ffcb2e99}}
@keyframes sw-shine{40%,100%{left:125%}}
@keyframes sw-portal{to{scale:90}}
`;
