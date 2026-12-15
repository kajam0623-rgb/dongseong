/**
 * 애니톡 캠퍼스 랜딩페이지 렌더러.
 *
 * data/<slug>.json 하나를 받아 완전히 독립 실행 가능한 정적 index.html 문자열을
 * 돌려준다. 일산 사이트(ilsan-anitok.vercel.app)의 디자인 언어를 그대로 따른다:
 * 검정 배경 · 애니톡 레드(#BD0D16) 액센트 · Pretendard · 번호 레이블 · 이모지 없음.
 *
 * 일산 원본은 React UMD로 리스트를 클라이언트 렌더링하지만, 여기서는 전부
 * 빌드 타임에 정적 HTML로 굽는다. 검색엔진이 본문을 그대로 읽고, 런타임 JS는
 * 스크롤 리빌 · 모바일 메뉴 · 갤러리 라이트박스만 담당한다.
 */

/** 문의 클릭(전화·네이버 예약·카카오톡·지도)을 GA4 이벤트로 보낸다. 치과 사이트들과 같은 코드·같은 이벤트 이름. */
const CLICK_JS = `(function(){var M=[['phone_click',['tel:']],['booking_click',['booking.naver.com','/booking']],['kakao_click',['pf.kakao.com','open.kakao.com']],['map_click',['map.naver.com','naver.me/','place.naver.com','map.kakao.com','kko.to','maps.google','goo.gl/maps']]];function k(h){var l=h.toLowerCase();for(var i=0;i<M.length;i++){for(var j=0;j<M[i][1].length;j++){var w=M[i][1][j];if(i===0?l.indexOf(w)===0:l.indexOf(w)>-1)return M[i][0]}}return null}document.addEventListener('click',function(e){try{var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;var h=a.getAttribute('href')||'',n=k(h);if(!n)return;var t=(a.textContent||'').split(String.fromCharCode(10)).join(' ').trim().slice(0,60);var p={link_url:h.slice(0,200),link_text:t,transport_type:'beacon'};if(typeof window.gtag==='function'){window.gtag('event',n,p)}else{(window.dataLayer=window.dataLayer||[]).push(['event',n,p])}}catch(x){}},true)})();`;

/** GA4 태그 + 문의 클릭. 메인·지역·블로그·404 모든 페이지 head 에 넣는다. */
function gaHead(d) {
  const id = d.analytics?.ga4;
  if (!id) return '';
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(id)}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${esc(id)}');</script>
<script>${CLICK_JS}</script>`;
}

/** HTML 텍스트 노드 이스케이프. 데이터의 모든 문자열은 반드시 이 함수를 거친다. */
export function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 속성값 안에 들어가는 URL. 스킴을 화이트리스트로 제한한다. */
function url(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (/^(https?:|tel:|mailto:|#|\/)/i.test(s)) return esc(s);
  return '';
}

/**
 * 시안의 본문은 한 문장 안에서 일부만 굵고, 줄도 정해진 자리에서 바꾼다.
 * 데이터에서 **굵게** 와 줄바꿈(\n)을 쓰면 그대로 그린다. esc() 를 먼저
 * 거친 뒤에 바꾸므로 입력값이 태그로 해석되지는 않는다(* 와 줄바꿈만 본다).
 */
function rich(v) {
  // 줄바꿈을 먼저 <br> 로 바꾼다. 굵게 표시가 줄을 넘어갈 때 . 이 \n 을
  // 잡지 못해 ** 가 글자로 그대로 남는 일이 있었다(네이버 예약 카드).
  return esc(v)
    .replace(/\n/g, '<br>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

/** JSON-LD 안에 넣는 문자열. </script> 탈출을 막는다. */
function jsonld(obj) {
  return JSON.stringify(obj, null, 2).replace(/</g, '\\u003c');
}

const digits = (s) => String(s ?? '').replace(/[^0-9]/g, '');

/** 앞말 받침에 맞는 조사를 고른다. 예) 조사('목동만화학원','을','를') → '을' */
function 조사(word, withBatchim, withoutBatchim) {
  const last = String(word || '').trim().slice(-1);
  const code = last.charCodeAt(0);
  if (!(code >= 0xac00 && code <= 0xd7a3)) return withoutBatchim;
  return (code - 0xac00) % 28 ? withBatchim : withoutBatchim;
}

/**
 * 네이버 예약 주소.
 * data 에 links.naverBooking 이 있으면 그것을 쓰고, 없으면 네이버 플레이스 ID로
 * 예약 탭 주소를 만든다(m.place.naver.com/place/<id>/booking). 해당 업체에
 * 예약이 열려 있지 않으면 네이버가 플레이스 홈으로 넘겨 주므로 링크가 죽지 않는다.
 */
function naverBooking(d) {
  if (d.links?.naverBooking) return d.links.naverBooking;
  const m = /place\/(\d+)/.exec(d.links?.naverPlace || '');
  return m ? `https://m.place.naver.com/place/${m[1]}/booking?entry=ple` : '';
}

/* ─────────────────────────────────────────────────────────────
 * 이미지 슬롯
 *
 * 사진은 세 단계로 해결한다:
 *   1. gal/<local> 파일이 실제로 있으면 그것을 쓴다 (최우선)
 *   2. 없으면 데이터의 remote URL로 폴백 (애니톡 자체 CDN)
 *   3. 둘 다 없으면 캡션이 박힌 플레이스홀더 블록
 * 지점 사진을 gal/ 에 떨궈 넣고 다시 빌드하면 자동으로 1번으로 승격된다.
 * ───────────────────────────────────────────────────────────── */
function resolveImage(slot, present) {
  if (!slot) return null;
  if (slot.local && present.has(slot.local)) {
    // present 가 Map 이면 사진의 실제 크기까지 들어 있다(Set 이던 시절의
    // 호출부와도 호환되도록 get 이 없으면 크기 없이 돌려준다).
    const size = typeof present.get === 'function' ? present.get(slot.local) : null;
    return { src: `/gal/${slot.local}`, kind: 'local', w: size?.w, h: size?.h };
  }
  if (slot.remote) return { src: slot.remote, kind: 'remote' };
  return null;
}

/** 캡션 없이 이미지(또는 플레이스홀더) 하나만. 카드·라이트박스에서 쓴다. */
function imgOnly(slot, present) {
  const img = resolveImage(slot, present);
  const label = slot?.caption || '사진 준비 중';
  if (!img) {
    return `<div class="ph" role="img" aria-label="${esc(
      label
    )}"><span class="ph-mark">ANITALK</span><span class="ph-cap">${esc(label)}</span></div>`;
  }
  return `<img src="${url(img.src)}" alt="${esc(slot.caption || '')}" loading="lazy" decoding="async">`;
}

function figure(slot, present, { className = 'fig', sizes = '' } = {}) {
  const img = resolveImage(slot, present);
  const cap = slot?.caption ? `<figcaption>${esc(slot.caption)}</figcaption>` : '';
  if (!img) {
    return `<figure class="${className} is-empty"><div class="ph" role="img" aria-label="${esc(
      slot?.caption || '사진 준비 중'
    )}"><span class="ph-mark">ANITALK</span><span class="ph-cap">${esc(
      slot?.caption || '사진 준비 중'
    )}</span></div>${cap}</figure>`;
  }
  const loading = slot.eager ? '' : ' loading="lazy" decoding="async"';
  return `<figure class="${className}"><img src="${url(img.src)}" alt="${esc(
    slot.caption || ''
  )}"${loading}${sizes ? ` sizes="${esc(sizes)}"` : ''}>${cap}</figure>`;
}

/* ───────────────────────────── CSS ───────────────────────────── */

const CSS = `
:root{
  --bg:#000000; --ink:#FFFFFF;
  --panel:#0F0F11; --panel-2:#141416; --line:#232326; --line-2:#33333A;
  --muted:#A8A8AC; --muted-2:#8A8A8A;
  /* 포인트 컬러 토큰 — 지점 테마(themeCss)가 이 값을 덮어쓴다. 기본은 애니톡 레드. */
  --accent:#BD0D16; --accent-lit:#FF3B45; --on-accent:#FFFFFF;
  --accent-line:rgba(255,255,255,.5);
  --mnav-bg:#8E0A10; --mnav-line:rgba(255,255,255,.2);
  --tag-bg:rgba(189,13,22,.92);
  --hero-grad:radial-gradient(120% 90% at 15% 10%,#2A0407 0%,#000 70%);
  --glow-grad:radial-gradient(circle,rgba(189,13,22,.55) 0%,rgba(0,0,0,0) 66%);
  --btn-hover-bg:#FFFFFF; --btn-hover-fg:var(--accent);
  --logo-filter:brightness(0) invert(1);
  --pulse:rgba(189,13,22,.55);
  --pad-y:clamp(96px,12vw,168px); --pad-x:clamp(20px,4vw,48px);
  --wrap:1400px;
}
*,*::before,*::after{box-sizing:border-box}
html{scroll-behavior:smooth}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
body{
  margin:0;background:var(--bg);color:var(--ink);
  font-family:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,system-ui,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  /* 자간은 지점 테마에서 덮어쓴다. 김포 시안은 -25(=-.025em) 를 지정했고,
     다른 지점은 지금까지의 -.03em 을 그대로 쓴다.
     장평 97 은 Pretendard Variable 에 폭(wdth) 축이 없어 브라우저에서
     재현할 수 없다. scaleX 로 눌러 넣으면 글자가 일그러지고 줄바꿈이
     어긋나므로 자간만 맞췄다. */
  letter-spacing:var(--track,-.03em);-webkit-font-smoothing:antialiased;overflow-x:clip;
}
img{max-width:100%;display:block}
a{color:inherit;text-decoration:none}
p,li,dd,dt,h1,h2,h3,h4{word-break:keep-all}
h1,h2,h3,h4{margin:0;font-weight:800;line-height:1.2}
figure{margin:0}
:focus-visible{outline:2px solid var(--accent-lit);outline-offset:3px}

/* 시안: 숫자와 영문은 자간 0. 값이 없는 지점은 본문 자간을 그대로 따른다. */
.hdr-tel,.stat-value,.cg-range,.pass .yr,.lb-close,time{letter-spacing:var(--track-num,inherit)}
.wrap{max-width:var(--wrap);margin:0 auto;padding-inline:var(--pad-x)}
.sec{padding-block:var(--pad-y)}
.sec--tint{background:var(--panel)}
.kicker{display:block;font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--accent-lit);margin-bottom:18px}
.h2{font-size:clamp(26px,3.2vw,40px);line-height:1.24;letter-spacing:-.04em}
.lede{margin:18px 0 0;max-width:62ch;font-size:clamp(15px,1.15vw,17px);line-height:1.8;color:var(--muted)}

/* 스크롤 진행 바 + 헤더 */
.progress{position:fixed;top:0;left:0;height:3px;width:0;background:var(--accent);z-index:80}
.hdr{position:sticky;top:0;z-index:60;background:var(--accent);color:var(--on-accent);box-shadow:0 2px 20px rgba(0,0,0,.4)}
.hdr-in{max-width:var(--wrap);margin:0 auto;padding:0 clamp(16px,3vw,36px);height:64px;display:flex;align-items:center;justify-content:space-between;gap:20px}
.brand{display:flex;align-items:center;gap:12px;min-width:0}
/* 원본 로고는 검정 워드마크다. 헤더 글자색에 맞춰 필터로 단색 전환한다. */
.brand-logo{height:26px;width:auto;flex:0 0 auto;filter:var(--logo-filter)}
/* 동그란 엠블럼형 로고. 가로형 워드마크와 같은 높이로 그리면 너무 작다. */
.brand-logo[data-shape=mark]{height:34px}
.foot-logo[data-shape=mark]{height:30px;opacity:1}
.brand-div{width:1px;height:20px;background:currentColor;opacity:.4;flex:0 0 auto}
.brand-name{font-size:clamp(14px,1.3vw,17px);font-weight:800;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (max-width:520px){.brand-logo{height:22px}.brand-logo[data-shape=mark]{height:28px}.brand-div,.brand-name{display:none}}
.nav{display:flex;align-items:center;gap:clamp(12px,1.6vw,26px)}
.nav a{font-size:14px;font-weight:600;padding:4px 0;border-bottom:2px solid transparent;white-space:nowrap;transition:border-color .34s cubic-bezier(.16,1,.3,1),opacity .34s cubic-bezier(.16,1,.3,1)}
.nav a:hover{border-bottom-color:currentColor}
.hdr-tel{display:inline-flex;align-items:center;gap:8px;background:var(--on-accent);color:var(--accent);font-size:14px;font-weight:800;padding:9px 18px;border-radius:999px;white-space:nowrap;transition:transform .3s cubic-bezier(.22,1.4,.36,1)}
.hdr-tel:hover{transform:translateY(-2px)}
.burger{display:none;width:42px;height:42px;border:1px solid var(--accent-line);border-radius:8px;background:none;color:var(--on-accent);cursor:pointer;padding:0;align-items:center;justify-content:center}
.burger span{display:block;width:18px;height:2px;background:currentColor;position:relative}
.burger span::before,.burger span::after{content:"";position:absolute;left:0;width:18px;height:2px;background:currentColor}
.burger span::before{top:-6px}.burger span::after{top:6px}
.mnav{display:none;background:var(--mnav-bg);color:var(--on-accent);border-top:1px solid var(--mnav-line)}
.mnav.is-open{display:block}
.mnav a{display:block;padding:15px clamp(16px,4vw,28px);font-size:15px;font-weight:600;border-bottom:1px solid var(--mnav-line)}
/* ── 시안 맞춤: 학원소개를 흰 배경으로 ──────────────────────────────
 * 시안에서 이 섹션만 흰 바탕에 짙은 글씨이고, 작품이 오른쪽 화면 끝까지
 * 닿는다. about.theme = 'light' 인 지점에만 적용되고 나머지는 그대로다. */
.sec--light{background:#FFFFFF;color:#15151A;padding-block:0}
.sec--light .kicker{color:#8A8A90}
.sec--light .h2{color:#15151A}
/* .about-copy p 가 밝은 회색을 주고 있어 같은 자리에서는 이기지 못한다.
 * 흰 바탕에서는 거의 읽히지 않으므로 더 좁은 선택자로 덮는다. */
.sec--light .about-copy p{color:#33333A}
.sec--light p{color:#33333A}
.sec--light .badge{background:transparent;border:1px solid #C9C9D0;color:#2A2A31}
.about-split{display:grid;grid-template-columns:minmax(0,1.04fr) minmax(0,.96fr);
  align-items:center;gap:0;height:clamp(620px,46vw,860px)}
.about-split .about-copy{overflow:auto}
.about-split .about-copy{padding:clamp(56px,5vw,88px) clamp(32px,3.4vw,64px) clamp(56px,5vw,88px)
  max(24px,calc((100vw - var(--wrap)) / 2 + 24px));justify-self:end;max-width:none}
/* 시안은 제목이 두 줄이다. 칼럼이 좁으면 세 줄로 떨어진다. */
.sec--light .h2{font-size:clamp(25px,2.4vw,44px);line-height:1.26}
/* 시안: 제목 첫 줄은 보통 굵기, 둘째 줄만 굵다. 본문도 일부만 굵다. */
.sec--light .h2{font-weight:400}
.sec--light .h2 b{font-weight:800}
.sec--light .about-copy b{font-weight:700;color:#15151A}
/* 오시는 길 카드 안의 굵은 첫 문장 */
html[data-skin=ppt] #visit .vcard b{font-weight:700;color:#FFFFFF}
/* 시안의 카드 버튼은 밑줄 링크가 아니라 테두리 박스이고 왼쪽에 붙는다. */
html[data-skin=ppt] #visit .vcard a.more{align-self:flex-start;margin-top:auto;display:inline-flex;align-items:center;
  gap:6px;padding:9px 14px;border:1px solid rgba(255,255,255,.55);border-bottom-width:1px;
  border-radius:6px;font-size:15px;font-weight:500;color:#FFFFFF;text-decoration:none}
html[data-skin=ppt] #visit .vcard a.more:hover{background:#FFFFFF;color:#15151A;border-color:#FFFFFF}
html[data-skin=ppt] #visit .vcard .social{justify-content:flex-start;margin-top:auto}
/* 작품은 화면 오른쪽 끝까지, 섹션 높이를 꽉 채운다. */
.about-art{align-self:stretch;position:relative;overflow:hidden}
.about-art .fig{height:100%;margin:0}
.about-art .fig img,.about-art .fig .ph{width:100%;height:100%;aspect-ratio:auto;
  max-height:none;object-fit:cover;border-radius:0}
.about-art figcaption{display:none}
@media (max-width:860px){
  .about-split{grid-template-columns:1fr;min-height:0}
  .about-split .about-copy{padding:clamp(48px,9vw,72px) var(--pad-x);justify-self:stretch;max-width:none}
  .about-art{height:clamp(300px,62vw,440px);order:-1}
}

/* ── 시안 맞춤: 갤러리 ─────────────────────────────────────────────
 * 캠퍼스 둘러보기는 가로(4:3), 작품 갤러리는 세로(3:3.45). 캡션은
 * 사진 바깥 가운데. 지금까지는 둘 다 정사각에 캡션이 왼쪽이었다. */
html[data-skin=ppt] #gallery .gal .shot img,html[data-skin=ppt] #gallery .gal .shot .ph{aspect-ratio:4/3}
html[data-skin=ppt] #works .gal .shot img,html[data-skin=ppt] #works .gal .shot .ph{aspect-ratio:3/3.45}
html[data-skin=ppt] #gallery .gal figcaption,html[data-skin=ppt] #works .gal figcaption{text-align:center}
html[data-skin=ppt] #gallery .gal .shot img,html[data-skin=ppt] #works .gal .shot img,
html[data-skin=ppt] #gallery .gal .shot .ph,html[data-skin=ppt] #works .gal .shot .ph{border-radius:16px}
/* 오시는 길 카드는 시안에서 왼쪽 정렬이다. */
html[data-skin=ppt] #visit .vcard{text-align:left;align-items:flex-start}
html[data-skin=ppt] #visit .vcard *{text-align:left}

@media (max-width:900px){
  .nav,.hdr-tel{display:none}
  .burger{display:inline-flex}
}

/* 히어로 */
.hero{position:relative;overflow:hidden;height:min(94vh,1000px);min-height:640px;display:flex;align-items:center}
.hero-bgw{position:absolute;inset:0;overflow:hidden;will-change:transform}
.hero-bg{position:absolute;inset:0;width:100%;height:112%;object-fit:cover;object-position:center 30%;background:var(--hero-grad);font-size:0;animation:kenburns 26s cubic-bezier(.4,0,.6,1) infinite;will-change:transform}
.hero-bg--none{background:var(--hero-grad)}
.hero-glow{position:absolute;top:0;left:0;width:70vw;height:70vw;max-width:900px;max-height:900px;background:var(--glow-grad);mix-blend-mode:screen;pointer-events:none;animation:heroglow 14s ease-in-out infinite}
.hero-scrim{position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.78) 0%,rgba(0,0,0,.42) 46%,rgba(0,0,0,.12) 100%)}
.hero-scrim-b{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.2) 0%,rgba(0,0,0,0) 34%,rgba(0,0,0,.72) 100%)}
.hero-in{position:relative;width:100%;max-width:var(--wrap);margin:0 auto;padding:0 clamp(20px,4vw,56px);will-change:transform,opacity}
.tag{display:inline-flex;align-items:center;gap:8px;background:var(--tag-bg);color:var(--on-accent);border-radius:999px;padding:8px 18px;font-size:13px;font-weight:700;margin-bottom:24px}
.hero h1{font-size:clamp(34px,5.4vw,72px);line-height:1.14;letter-spacing:-.05em;text-shadow:0 6px 34px rgba(0,0,0,.8)}
.hero h1 .over{display:block;font-size:.56em;font-weight:700;letter-spacing:-.03em;margin-bottom:10px}
/* ── 시안 맞춤: 히어로 ──────────────────────────────────────────────
 * 시안은 글자가 지금보다 한참 작고, 'since 2012' 가 주황 알약이 아니라
 * 평문이며, 둘째 줄이 한 줄 안에서 앞(regular)/뒤(bold)만 갈린다. */
html[data-skin=ppt] .hero .tag-plain{margin:0 0 6px;font-size:clamp(17px,1.5vw,22px);font-weight:400;
  color:#FFFFFF;letter-spacing:var(--track-num,normal);text-shadow:0 4px 24px rgba(0,0,0,.8)}
html[data-skin=ppt] .hero h1{font-size:clamp(27px,2.6vw,38px);line-height:1.34;letter-spacing:-.025em}
html[data-skin=ppt] .hero h1 .over{display:block;font-size:1em;font-weight:400;letter-spacing:-.025em;margin-bottom:6px}
html[data-skin=ppt] .hero h1 .over b{font-weight:800}
html[data-skin=ppt] .hero h1 .lit--box{font-weight:800;font-size:1.32em}
html[data-skin=ppt] .hero-sub{font-size:clamp(15px,1.25vw,19px);font-weight:400}
.hero h1 .lit{color:var(--accent-lit)}
/* 김포 시안: 학원 이름을 오렌지 판으로 덮고 그 위에 흰 글자를 올린다.
 * box-decoration-break 가 있어야 두 줄로 접혀도 양끝 여백이 유지된다. */
.hero h1 .lit--box{color:var(--on-accent);background:var(--accent);padding:.06em .2em .12em;
  border-radius:4px;-webkit-box-decoration-break:clone;box-decoration-break:clone;
  box-shadow:0 10px 30px rgba(0,0,0,.45)}
.hero h1[data-reveal]{transform:none}
.hero h1 .w{display:inline-block;will-change:transform,opacity;opacity:0;transform:translateY(.5em);transition:opacity .42s ease-out var(--d,0ms),transform .62s cubic-bezier(.16,1,.3,1) var(--d,0ms)}
.hero h1.is-in .w{opacity:1;transform:none}
.hero-sub{margin:24px 0 0;font-size:clamp(15px,1.6vw,21px);font-weight:700;text-shadow:0 2px 16px rgba(0,0,0,.85)}
.cta-row{display:flex;flex-wrap:wrap;gap:12px;margin-top:32px}
.btn{display:inline-flex;align-items:center;gap:10px;font-size:16px;font-weight:800;padding:16px 32px;border-radius:999px;transition:transform .52s cubic-bezier(.22,1.4,.36,1),background .32s ease,color .32s ease}
.btn:hover{transform:translateY(-3px) scale(1.03)}
.hero .btn--solid{animation:pulse 2.6s ease-out infinite}
.btn--solid{background:var(--accent);color:var(--on-accent)}
.btn--solid:hover{background:var(--btn-hover-bg);color:var(--btn-hover-fg)}
.btn--ghost{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.4);color:#fff;font-weight:700;backdrop-filter:blur(8px)}
.btn--ghost:hover{background:#fff;color:#111}
.scroll-dot{position:absolute;bottom:26px;left:50%;transform:translateX(-50%);width:22px;height:34px;border:1px solid rgba(255,255,255,.5);border-radius:999px;display:flex;justify-content:center;padding-top:7px}
.scroll-dot i{width:3px;height:6px;border-radius:2px;background:#fff;animation:dot 1.9s cubic-bezier(.2,.8,.2,1) infinite}
@keyframes kenburns{0%,100%{transform:scale(1.06) translate3d(0,0,0)}50%{transform:scale(1.16) translate3d(-1.6%,-1.2%,0)}}
@keyframes heroglow{0%,100%{opacity:.25;transform:translate(-18%,-10%) scale(1)}50%{opacity:.5;transform:translate(-12%,-6%) scale(1.15)}}
@keyframes pulse{0%,100%{box-shadow:0 0 0 0 var(--pulse)}70%{box-shadow:0 0 0 22px rgba(0,0,0,0)}}
@keyframes dot{0%{opacity:0;transform:translateY(0)}40%{opacity:1}100%{opacity:0;transform:translateY(11px)}}

/* about */
.about-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:clamp(28px,4vw,72px);align-items:center}
.about-copy p{margin:0 0 18px;font-size:clamp(15px,1.15vw,17px);line-height:1.85;color:#D6D6D8}
.about-copy p:last-of-type{margin-bottom:0}
.badges{display:flex;flex-wrap:wrap;gap:10px;margin-top:30px}
.badge{border:1px solid var(--line-2);border-radius:6px;padding:10px 16px;font-size:13px;font-weight:600;color:#D6D6D8;background:var(--panel-2)}
.about-figs{display:grid;grid-template-columns:1fr 1fr;gap:12px}
/* 사진이 한 장일 때(김포 시안)는 자르지 않고 원래 비율 그대로 크게 건다. */
.about-figs--solo{grid-template-columns:1fr}
.about-figs.about-figs--solo .fig:first-child img,.about-figs.about-figs--solo .fig:first-child .ph{aspect-ratio:auto;max-height:min(70vh,620px);width:auto;max-width:100%;margin-inline:auto;border-radius:14px}
.about-figs .fig:first-child{grid-column:1/-1}
.fig img,.fig .ph{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px}
.about-figs .fig:first-child img,.about-figs .fig:first-child .ph{aspect-ratio:16/9}
@media (max-width:860px){.about-grid{grid-template-columns:1fr}}

/* 플레이스홀더 */
.ph{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:
  repeating-linear-gradient(135deg,#141416 0 12px,#101012 12px 24px);
  border:1px solid var(--line);color:var(--muted-2);text-align:center;padding:18px}
.ph-mark{font-size:11px;font-weight:800;letter-spacing:.28em;color:#4A4A50}
.ph-cap{font-size:13px;font-weight:600;line-height:1.5;max-width:22ch}

/* 실적 카드 */
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:44px}
.stat{background:var(--panel-2);border:1px solid var(--line);border-radius:14px;padding:clamp(26px,2.6vw,36px);display:flex;flex-direction:column;gap:8px}
.stat-when{font-size:12px;font-weight:700;letter-spacing:.1em;color:var(--muted-2)}
.stat-label{font-size:14.5px;font-weight:700;color:#D6D6D8;margin-bottom:2px}
.stat-value{font-size:clamp(42px,4.6vw,62px);font-weight:800;letter-spacing:-.055em;line-height:1.02;color:var(--accent-lit);overflow-wrap:anywhere}
.stat-value[data-len="mid"]{font-size:clamp(34px,3.7vw,50px)}.stat-value[data-len="long"]{font-size:clamp(27px,2.9vw,39px);letter-spacing:-.045em}.stat-value .unit{display:inline-block;white-space:nowrap;font-size:.32em;font-weight:700;margin-left:8px;letter-spacing:-.02em;color:#D6D6D8}
.stat-detail{margin:10px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px}
.stat-detail li{font-size:13px;line-height:1.6;color:var(--muted)}

/* 합격 명단 */
.pass{margin:44px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px}
.pass li{display:flex;align-items:center;gap:14px;padding:18px 20px;text-align:left;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;transition:background .3s ease,border-color .3s ease,transform .5s cubic-bezier(.22,1.4,.36,1),box-shadow .42s cubic-bezier(.16,1,.3,1)}
.pass li:hover{background:#1A1A1D;border-color:var(--accent);transform:translateY(-3px);box-shadow:0 12px 30px rgba(0,0,0,.45)}
.pass .yr{flex:0 0 auto;background:var(--accent);color:var(--on-accent);font-size:12px;font-weight:800;letter-spacing:.02em;padding:5px 10px;border-radius:999px}
.pass .what{flex:1 1 auto;min-width:0;font-size:14.5px;font-weight:700;letter-spacing:-.03em;line-height:1.45;overflow-wrap:anywhere}
.pass .who{flex:0 1 auto;min-width:0;font-size:14.5px;font-weight:800;letter-spacing:-.02em;color:var(--accent-lit)}
.note{margin:26px 0 0;font-size:13px;line-height:1.7;color:var(--muted-2)}

/* 수업 과목 */
/* 수업 과목 — 2열 그리드(김포 시안). 반마다 작품 띠 + 한 줄 설명. */
.cgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:46px 44px;margin-top:48px}
.cg-head{display:flex;align-items:baseline;gap:12px;margin-bottom:18px;flex-wrap:wrap}
.cg-name{font-size:clamp(21px,2.3vw,30px);font-weight:800;letter-spacing:-.04em}
.cg-range{font-size:14px;font-weight:700;color:var(--muted)}
.cg-card{background:var(--panel-2);border:1px solid var(--line);border-radius:16px;overflow:hidden}
/* 띠의 높이는 고정이고 사진은 그 안에서 잘린다. 그리드로 짜면 행이 auto 라
 * img 의 height:100% 가 풀리지 않아 세로 사진이 카드 밖으로 넘쳤다(디지털
 * 드로잉반 작품이 캡션을 덮던 문제). flex 는 높이가 확정이라 100% 가 먹는다. */
/* 시안은 사진을 잘라 넣지 않는다. 띠 높이는 고정하되 그림은 제 비율대로
 * 담는다(contain). cover 로 두면 세로 작품의 위아래가 잘려 나간다. */
.cg-shots{display:flex;gap:2px;height:clamp(190px,21vw,268px);overflow:hidden;background:#0C0C0E}
.cg-shots>*{flex:1 1 0;min-width:0;height:100%;display:block;padding:0;border:0;background:#0C0C0E;cursor:zoom-in}
.cg-shots img,.cg-shots .ph{width:100%;height:100%;object-fit:cover;border-radius:0}
.cg-cap{margin:0;padding:18px 20px;font-size:15px;line-height:1.65;color:var(--ink)}
.lede--mid{margin-left:auto;margin-right:auto;text-align:center}
.class-group{margin-top:56px}
.class-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:14px;padding-bottom:16px;border-bottom:1px solid var(--line-2)}
.class-no{font-size:12px;font-weight:800;letter-spacing:.16em;color:var(--accent-lit)}
.class-name{font-size:clamp(20px,2vw,26px);letter-spacing:-.04em}
.class-range{font-size:13px;font-weight:700;color:var(--muted)}
.class-lead{margin:14px 0 0;font-size:14px;line-height:1.8;color:var(--muted);max-width:70ch}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,480px));justify-content:center;gap:16px;margin-top:26px}
.card{background:var(--panel-2);border:1px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column;transform-style:preserve-3d}
.card img{transform-origin:center;will-change:transform}
.card img,.card .ph{width:100%;aspect-ratio:4/3;object-fit:cover;border:0;border-radius:0}
.card-body{padding:20px;display:flex;flex-direction:column;gap:8px}
.card-eyebrow{font-size:12px;font-weight:700;letter-spacing:.08em;color:var(--accent-lit)}
.card-title{font-size:18px;letter-spacing:-.03em}
.card-desc{margin:0;font-size:13.5px;line-height:1.75;color:var(--muted)}

/* 갤러리 */
.gal{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:38px}
.gal .fig img,.gal .fig .ph{aspect-ratio:1/1;border-radius:12px}
.gal .fig{position:relative}
.gal figcaption{margin-top:9px;font-size:12.5px;color:var(--muted-2);line-height:1.5}
.gal button.shot{display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in}

/* 과정 */
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:44px;counter-reset:s}
.step{border:1px solid var(--line);border-radius:12px;padding:26px 20px;background:var(--panel-2)}
.step-no{font-size:12px;font-weight:800;letter-spacing:.16em;color:var(--accent-lit)}
.step-name{margin-top:12px;font-size:16px;font-weight:700;line-height:1.4}

/* FAQ */
.faq{margin-top:40px;border-top:1px solid var(--line)}
.faq details{border-bottom:1px solid var(--line)}
.faq summary{list-style:none;cursor:pointer;padding:22px 44px 22px 34px;position:relative;font-size:16px;font-weight:700;line-height:1.55}
.faq summary::-webkit-details-marker{display:none}
.faq summary::before{content:"Q";position:absolute;left:0;top:22px;font-size:14px;font-weight:800;color:var(--accent-lit)}
.faq summary::after{content:"";position:absolute;right:6px;top:30px;width:9px;height:9px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg);transition:transform .25s ease}
.faq details[open] summary::after{transform:rotate(-135deg)}
.faq .ans{padding:0 34px 26px;font-size:14.5px;line-height:1.85;color:var(--muted)}
.faq .ans a{color:var(--accent-lit);text-decoration:underline;text-underline-offset:3px}

/* 오시는 길 / 푸터 */
.visit{background:var(--panel);border-top:1px solid var(--line)}
.visit-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin-top:44px}
.vcard{border:1px solid var(--line);border-radius:14px;padding:clamp(24px,2.4vw,32px);background:var(--panel-2);display:flex;flex-direction:column;gap:10px}
.vcard h3{font-size:13px;font-weight:800;letter-spacing:.14em;color:var(--accent-lit)}
.vcard p{margin:0;font-size:15px;line-height:1.75;color:#D6D6D8}
.vcard .big{font-size:20px;font-weight:800;letter-spacing:-.03em}
.vcard a.more{margin-top:6px;font-size:14px;font-weight:700;color:#fff;border-bottom:1px solid var(--line-2);padding-bottom:4px;align-self:flex-start}
.vcard a.more:hover{border-bottom-color:var(--accent-lit)}
.social{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}
.social a{border:1px solid var(--line-2);border-radius:6px;padding:9px 15px;font-size:13px;font-weight:600;color:#D6D6D8}
.social a:hover{border-color:var(--accent-lit);color:#fff}
.foot{border-top:1px solid var(--line);padding-block:40px;font-size:12.5px;line-height:1.9;color:var(--muted-2)}
.foot-logo{height:24px;width:auto;margin-bottom:24px;filter:var(--logo-filter);opacity:.85}
.foot .sites{display:flex;flex-wrap:wrap;gap:8px 18px;margin-bottom:22px}
.foot .sites a{font-size:13px;font-weight:600;color:var(--muted)}
.foot .sites a:hover{color:#fff}

/* 모바일 하단 고정 바 */
/* 우측 사이드 퀵바 — 평소엔 아이콘, 올리면 글자가 펼쳐진다 */
.rail{position:fixed;right:20px;top:50%;transform:translateY(-50%);z-index:70;display:flex;flex-direction:column;gap:10px;align-items:flex-end}
.rail a{display:flex;align-items:center;height:48px;padding:0 14px;border-radius:999px;background:rgba(20,20,22,.72);backdrop-filter:blur(14px) saturate(1.3);border:1px solid rgba(255,255,255,.12);color:#fff;overflow:hidden;box-shadow:0 8px 28px rgba(0,0,0,.45);transition:background .32s ease,border-color .32s ease,color .32s ease,box-shadow .42s cubic-bezier(.16,1,.3,1),transform .52s cubic-bezier(.22,1.4,.36,1)}
.rail a.pri{background:var(--accent);border-color:var(--accent);color:var(--on-accent);box-shadow:0 8px 28px var(--pulse)}
.rail a:hover{background:var(--accent);border-color:var(--accent);color:var(--on-accent);transform:translateX(-4px)}
.rail a.pri:hover{background:var(--btn-hover-bg);border-color:var(--btn-hover-bg);color:var(--btn-hover-fg)}
.rail svg{flex:0 0 auto}
.rail span{max-width:0;opacity:0;margin-left:0;white-space:nowrap;font-size:13px;font-weight:700;letter-spacing:-.02em;overflow:hidden;transition:max-width .46s cubic-bezier(.16,1,.3,1),opacity .32s ease,margin-left .46s cubic-bezier(.16,1,.3,1)}
.rail a:hover span,.rail a:focus-visible span{max-width:120px;opacity:1;margin-left:9px}
@media (max-width:900px){.rail{display:none}}
@media (prefers-reduced-motion:reduce){.rail a,.rail span{transition:none}}

.qbar{position:fixed;left:0;right:0;bottom:0;z-index:70;display:none;grid-template-columns:1fr 1fr;gap:1px;background:var(--line)}
.qbar a{padding:15px 8px;text-align:center;font-size:14px;font-weight:800;background:#141416}
.qbar a.pri{background:var(--accent);color:var(--on-accent)}
@media (max-width:760px){.qbar{display:grid}body{padding-bottom:54px}}

/* 라이트박스 */
.lb{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.94);display:none;align-items:center;justify-content:center;padding:24px}
.lb.is-open{display:flex}
.lb img{max-width:min(1200px,92vw);max-height:88vh;width:auto;object-fit:contain;border-radius:6px}
.lb-close{position:absolute;top:18px;right:20px;width:44px;height:44px;border:1px solid var(--line-2);border-radius:50%;background:none;color:#fff;font-size:22px;cursor:pointer;line-height:1}

/* 스크롤 리빌 */
[data-reveal]{opacity:0;transform:translateY(26px);will-change:transform,opacity;transition:opacity .38s ease-out,transform .58s cubic-bezier(.16,1,.3,1)}
[data-reveal].is-in{opacity:1;transform:none}
/* 카드가 아래에서 세워지듯 넘어오는 등장. 합격 명단처럼 한 줄씩
 * 시선이 따라가야 하는 목록에 쓴다(일산 캠퍼스와 같은 모션). */
[data-reveal][data-fx="flip"]{transform-origin:50% 100%;transform:perspective(900px) rotateX(-72deg) translateY(26px) scale(.96);transition:opacity .46s ease-out,transform .76s cubic-bezier(.2,1.25,.34,1)}
[data-reveal][data-fx="flip"].is-in{transform:none}
@media (prefers-reduced-motion:reduce){
  [data-reveal],[data-reveal][data-fx="flip"]{opacity:1;transform:none;transition:none}
  .hero h1 .w{opacity:1;transform:none;transition:none}
  .hero-bg,.hero-glow,.hero .btn--solid{animation:none}
  .scroll-dot i{animation:none}
}
`;

/* ───────────────────── 모바일 최적화 · 랜딩페이지 ─────────────────────
 * 이 블록은 위 기본 스타일을 덮어쓴다. 순서를 바꾸지 말 것.
 * ───────────────────────────────────────────────────────────────── */
const CSS_MOBILE = `
/* 터치 기기 기본기 */
html{-webkit-text-size-adjust:100%}
body{-webkit-tap-highlight-color:transparent}
a,button,summary{touch-action:manipulation}

/* 화면 밖 섹션은 그릴 필요가 없다. 저사양 안드로이드에서 스크롤이 확 가벼워진다. */
.sec{content-visibility:auto;contain-intrinsic-size:auto 900px}
.hero,.visit{content-visibility:visible}

/* 히어로 — 모바일 브라우저 주소창 때문에 100vh가 잘린다. svh로 맞춘다. */
@supports (height:100svh){.hero{height:min(94svh,1000px)}}

@media (max-width:900px){
  :root{--pad-y:clamp(68px,11vw,120px)}
  .hero{height:auto;min-height:auto;padding-block:clamp(104px,22vw,150px) clamp(76px,16vw,110px)}
  @supports (height:100svh){.hero{height:auto;min-height:88svh}}
  .hero h1{font-size:clamp(29px,7.6vw,46px);line-height:1.18;letter-spacing:-.045em}
  .hero h1 .over{font-size:.6em;margin-bottom:8px}
  .hero-sub{font-size:clamp(14px,4vw,18px);margin-top:18px}
  .tag{font-size:12px;padding:7px 14px;margin-bottom:18px;line-height:1.45}
  .hero-scrim{background:linear-gradient(90deg,rgba(0,0,0,.82) 0%,rgba(0,0,0,.62) 60%,rgba(0,0,0,.42) 100%)}
  .hero-glow{width:110vw;height:110vw}
  .scroll-dot{display:none}
  .cta-row{margin-top:26px;gap:10px}
  /* 손가락으로 누르는 버튼은 화면 폭을 꽉 채우는 편이 실수가 없다. */
  .cta-row .btn{flex:1 1 100%;justify-content:center;padding:15px 20px;font-size:15px;min-height:52px}
}

@media (max-width:760px){
  .h2{font-size:clamp(22px,5.6vw,32px)}
  .lede{font-size:15px;line-height:1.75}
  .about-figs{gap:10px}
  /* 220px 최소폭이면 375px 화면에서 1열이 된다. 사진 갤러리는 2열이 훨씬 낫다. */
  .gal{grid-template-columns:repeat(auto-fill,minmax(min(46%,150px),1fr));gap:10px;margin-top:28px}
  .gal figcaption{font-size:11.5px;margin-top:7px}
  .cards{grid-template-columns:1fr;gap:12px}
  .cgrid{grid-template-columns:1fr;gap:30px;margin-top:32px}
  .cg-shots{height:clamp(170px,46vw,230px)}
  .stats{grid-template-columns:1fr;gap:10px}
  .pass{grid-template-columns:1fr}
  .steps{grid-template-columns:repeat(auto-fit,minmax(min(46%,140px),1fr));gap:10px}
  .step{padding:20px 16px}
  .visit-grid{grid-template-columns:1fr;gap:10px}
  .class-group{margin-top:38px}.pass li{padding:15px 16px;gap:11px}.pass .what{font-size:14px}
  .faq summary{padding:19px 40px 19px 28px;font-size:15px}
  .faq summary::before{top:19px}
  .faq summary::after{top:26px}
  .faq .ans{padding:0 28px 22px;font-size:14px}
  .social a{padding:11px 16px}
  .foot .sites{gap:10px 16px}
  .foot .sites a{padding:4px 0}
}

@media (max-width:400px){
  :root{--pad-x:18px}
  .btn{font-size:15px;padding:15px 22px}
  .badge{font-size:12px;padding:9px 13px}
}

/* 하단 고정 바 — 3개 액션. 아이폰 홈 인디케이터를 피해서 앉힌다. */
.qbar{grid-template-columns:repeat(3,1fr);padding-bottom:env(safe-area-inset-bottom,0px);background:var(--line)}
.qbar a{display:flex;align-items:center;justify-content:center;min-height:54px;padding:10px 4px;font-size:13.5px;letter-spacing:-.04em;line-height:1.25}
.qbar a .sm{font-size:12px;font-weight:700}
@media (max-width:760px){body{padding-bottom:calc(56px + env(safe-area-inset-bottom,0px))}}
@media (max-width:340px){.qbar a{font-size:12.5px}}

/* 라이트박스 — 모바일에서 배경이 같이 스크롤되지 않게 */
.lb{overscroll-behavior:contain;padding:16px}
.lb-close{top:calc(12px + env(safe-area-inset-top,0px));right:12px}

/* ── 지역 랜딩페이지 ── */
.lp-head{padding-block:clamp(84px,10vw,132px) clamp(40px,5vw,64px);background:var(--hero-grad);border-bottom:1px solid var(--line)}
.crumb{font-size:12.5px;color:var(--muted-2);margin-bottom:20px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.crumb a{color:var(--muted);border-bottom:1px solid transparent}
.crumb a:hover{color:#fff;border-bottom-color:var(--accent-lit)}
.crumb span[aria-hidden]{opacity:.5}
.lp-h1{font-size:clamp(28px,4.4vw,52px);line-height:1.2;letter-spacing:-.045em}
.lp-h1 .lit{color:var(--accent-lit)}
.lp-sub{margin:20px 0 0;max-width:64ch;font-size:clamp(15px,1.2vw,18px);line-height:1.8;color:#D6D6D8}
.prose p{margin:0 0 18px;font-size:clamp(15px,1.15vw,17px);line-height:1.9;color:#D6D6D8;max-width:72ch}
.prose p:last-child{margin-bottom:0}
.lp-points{margin:32px 0 0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.lp-points li{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:20px 22px}
.lp-points b{display:block;font-size:15px;margin-bottom:8px;letter-spacing:-.03em}
.lp-points span{font-size:13.5px;line-height:1.75;color:var(--muted)}
@media (max-width:760px){.lp-points{grid-template-columns:1fr}}
.lp-list{margin:32px 0 0;padding:0;list-style:none;border-top:1px solid var(--line)}
.lp-list li{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px;padding:15px 2px;border-bottom:1px solid var(--line);font-size:14.5px;line-height:1.6}
.lp-list .k{flex:0 0 auto;font-size:12px;font-weight:800;letter-spacing:.02em;color:var(--accent-lit);min-width:74px}
.lp-list .v{flex:1 1 220px;font-weight:600}
.lp-list /* 줄어들 수 있어야 한다. 0 0 auto 로 두면 긴 설명이 그대로 버텨서 좁은
 * 화면에서 줄 전체가 밖으로 밀려 나간다(학원소식 목록이 390px 에서
 * 134px 넘쳤다). min-width:0 이 있어야 flex 안에서 글이 접힌다. */
.m{flex:0 1 auto;min-width:0;font-size:13px;color:var(--muted-2)}
.lp-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:32px}
.lp-links a{border:1px solid var(--line-2);border-radius:999px;padding:10px 18px;font-size:13.5px;font-weight:600;color:#D6D6D8;background:var(--panel-2);min-height:44px;display:inline-flex;align-items:center}
.lp-links a:hover{border-color:var(--accent-lit);color:#fff}
.lp-links a[aria-current]{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.lp-cta{background:var(--panel);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.lp-cta .cta-row{margin-top:28px}
.lp-cta .btn{min-height:54px}

/* 정렬 — 일산 캠퍼스와 같은 규칙.
 * 섹션 머리(라벨 · 제목 · 리드문)와 안내 카드 · 푸터만 가운데로 모으고,
 * 카드 본문 · 목록 · 소개글은 읽기 좋게 왼쪽 정렬을 유지한다.
 * 그리드는 폭을 그대로 채운다(가운데로 좁히지 않는다). */
.sec > .wrap > .kicker,
.sec > .wrap > .h2,
.sec > .wrap > .lede,
.sec > .wrap > .note{text-align:center}
.lede,.note{margin-inline:auto}
.class-head{justify-content:center}
.vcard{align-items:center;text-align:center}
.vcard a.more{align-self:center}
.social{justify-content:center}
.foot{text-align:center}
.foot-logo{margin-inline:auto}
.foot .sites{justify-content:center}

/* 터치 영역 — 밑줄 링크는 보이는 높이가 23px 라 손가락으로 누르기 어렵다.
 * 레이아웃을 건드리지 않고 가상요소로 히트 영역만 44px 로 넓힌다. */
.vcard a.more,.foot .sites a{position:relative}
.vcard a.more::after,.foot .sites a::after{content:"";position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);height:44px}
`;

/* ─────────────────────────── 테마 ───────────────────────────
 * 지점마다 포인트 컬러가 다르다. 색은 전부 CSS 변수 한 곳에서만 갈리므로
 * data/_shared.json 의 themes 에 항목을 추가하고 지점 데이터에서 theme 이름만
 * 지정하면 된다. 마크업과 레이아웃은 전 지점이 동일하다.
 * ───────────────────────────────────────────────────────────── */
/**
 * 본문 글꼴(Pretendard Variable v1.3.9) 을 불러오는 <link>.
 *
 * 기본은 지금까지와 같은 jsdelivr CDN 이다. site.selfHostFont 를 켠 지점은
 * sites/<slug>/fonts/ 에 넣어 둔 같은 버전의 파일을 제 도메인에서 내려 준다.
 * 바깥 CDN 이 막히거나 느린 환경에서도 글꼴이 그대로 나오고, 접속이 한 곳으로
 * 줄어 첫 글자가 늦게 바뀌는 일도 없다. 동적 서브셋이라 브라우저는 그 페이지에
 * 실제로 쓰인 글자 묶음만 받아 간다.
 */
/**
 * 로고 자리. 지점이 brandWord 를 주면 이미지 대신 글자로 그린다.
 * 김포 시안의 로고는 흰 'ANITALK' 아래 작은 영문 한 줄이다. 바깥 서버의
 * 이미지를 쓰면 그 서버가 막히거나 느릴 때 로고 자리가 비고, 색도 필터로
 * 뒤집어야 해서 시안과 미묘하게 달라진다. 글자로 그리면 둘 다 없어진다.
 */
function logoMark(d, cls, h, w, extra = '') {
  if (d.brandWord) {
    return `<span class="${cls} logo-word" role="img" aria-label="애니톡"><b>${esc(d.brandWord.main)}</b>${
      d.brandWord.sub
        ? // 아주 작은 글자는 브라우저가 자간을 뭉개서, 폭을 ANITALK 에 맞춘 SVG 글자로 그린다.
          `<small aria-hidden="true"><svg viewBox="0 0 200 9" preserveAspectRatio="none"><text x="0" y="7.6" textLength="200" lengthAdjust="spacingAndGlyphs">${esc(
            d.brandWord.sub
          )}</text></svg></small>`
        : ''
    }</span>`;
  }
  const box = logoBox(d, h, w);
  return `<img class="${cls}" src="${url(d.brandLogo)}" alt="애니톡" width="${box.w}" height="${box.h}"${box.attr}${extra}>`;
}

/**
 * 머리글 · 꼬리글 로고의 고유 비율. 기본은 지금까지 쓰던 가로형 워드마크
 * (98x26) 다. 지점이 제 로고를 들고 있으면 data 의 brandLogoBox 로
 * 알려 준다. 값이 맞아야 글꼴보다 늦게 내려온 그림이 자리를 밀지 않는다.
 */
function logoBox(d, h, w) {
  // 지점이 제 로고를 들고 있지 않으면 지금까지 쓰던 공용 워드마크 그대로다.
  // 비율을 다시 계산하면 반올림이 1px 달라져 7개 지점의 결과물이 전부
  // 바뀌므로, 기본값은 계산하지 않고 원래 숫자를 그대로 돌려준다.
  if (!d.brandLogoBox) return { w, h, attr: '' };
  const ratio = d.brandLogoBox.w / d.brandLogoBox.h;
  // 정사각에 가까우면 엠블럼. 가로로 긴 워드마크와 그리는 크기가 다르다.
  const mark = ratio > 0.8 && ratio < 1.25;
  const hh = mark ? Math.round(h * 1.3) : h;
  return { w: Math.round(ratio * hh), h: hh, attr: mark ? ' data-shape="mark"' : '' };
}

function fontHead(d, { preconnect = true } = {}) {
  if (d.site?.selfHostFont) return '<link rel="stylesheet" href="/fonts/pretendard.css">';
  return (
    (preconnect ? '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>\n' : '') +
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">'
  );
}

const THEME_KEYS = {
  accent: '--accent',
  accentLit: '--accent-lit',
  onAccent: '--on-accent',
  accentLine: '--accent-line',
  mnavBg: '--mnav-bg',
  mnavLine: '--mnav-line',
  tagBg: '--tag-bg',
  heroGrad: '--hero-grad',
  glowGrad: '--glow-grad',
  btnHoverBg: '--btn-hover-bg',
  btnHoverFg: '--btn-hover-fg',
  logoFilter: '--logo-filter',
  pulse: '--pulse',
  track: '--track',
  trackNum: '--track-num',
};

/** 지점 테마를 :root 오버라이드로 뽑는다. 값이 없는 키는 기본(레드)을 그대로 쓴다. */
function themeCss(theme) {
  if (!theme) return '';
  const rules = Object.entries(THEME_KEYS)
    .filter(([k]) => theme[k])
    .map(([k, v]) => `${v}:${String(theme[k]).replace(/[<>]/g, '')}`)
    .join(';');
  return rules ? `\n:root{${rules}}` : '';
}

/* ───────────────────────────── JS ───────────────────────────── */

const JS = `
(function(){
  var rm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 이미지가 못 뜨면(원격 CDN 삭제·차단 등) 깨진 아이콘 대신 플레이스홀더로 바꾼다.
  document.addEventListener('error', function(e){
    var img = e.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.fellBack) return;
    img.dataset.fellBack = '1';
    if (img.classList.contains('hero-bg')) {
      var d = document.createElement('div');
      d.className = 'hero-bg hero-bg--none';
      img.replaceWith(d);
      return;
    }
    var ph = document.createElement('div');
    ph.className = 'ph';
    ph.setAttribute('role', 'img');
    ph.setAttribute('aria-label', img.alt || '사진 준비 중');
    ph.innerHTML = '<span class="ph-mark">ANITALK</span><span class="ph-cap"></span>';
    ph.querySelector('.ph-cap').textContent = img.alt || '사진 준비 중';
    var btn = img.closest('button.shot');
    (btn || img).replaceWith(ph);
  }, true);

  // 스크롤 진행 바
  var bar = document.querySelector('[data-progress]');
  if (bar) {
    var tick = false;
    addEventListener('scroll', function(){
      if (tick) return; tick = true;
      requestAnimationFrame(function(){
        var h = document.documentElement.scrollHeight - innerHeight;
        bar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + '%';
        tick = false;
      });
    }, { passive: true });
  }

  // 히어로 제목: 단어 단위로 쪼개 순차 등장 (80ms부터 38ms 간격)
  var h1 = document.querySelector('.hero h1');
  if (h1 && !rm) {
    var n = 0;
    var split = function(node){
      Array.prototype.slice.call(node.childNodes).forEach(function(ch){
        if (ch.nodeType === 3) {
          var parts = ch.textContent.split(/(\\s+)/).filter(function(t){ return t.length; });
          if (!parts.length) return;
          var frag = document.createDocumentFragment();
          parts.forEach(function(p){
            if (/^\\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var w = document.createElement('span');
            w.className = 'w';
            w.textContent = p;
            w.style.setProperty('--d', (80 + n++ * 38) + 'ms');
            frag.appendChild(w);
          });
          node.replaceChild(frag, ch);
        } else if (ch.nodeType === 1 && ch.tagName !== 'BR') {
          split(ch);
        }
      });
    };
    split(h1);
  }

  // 스크롤 리빌
  var pending = [];
  var targets = document.querySelectorAll('[data-reveal]');
  var play = function(el){
    var d = parseInt(el.getAttribute('data-reveal'), 10) || 0;
    setTimeout(function(){ el.classList.add('is-in'); }, d);
  };
  if (rm || !('IntersectionObserver' in window)) {
    targets.forEach(function(el){ el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        var i = pending.indexOf(e.target);
        if (i > -1) pending.splice(i, 1);
        play(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });
    targets.forEach(function(el){ pending.push(el); io.observe(el); });
  }

  // 실적 숫자 카운트업 (1.2초, ease-out cubic)
  if (!rm && 'IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (!e.isIntersecting) return;
        cio.unobserve(e.target);
        var node = e.target.firstChild;
        var target = parseInt(node.textContent, 10);
        var dur = 1200, t0 = performance.now();
        var tick = function(t){
          var p = Math.min(1, (t - t0) / dur);
          node.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.4 });
    document.querySelectorAll('.stat-value').forEach(function(el){
      var f = el.firstChild;
      if (f && f.nodeType === 3 && /^\\d+$/.test(f.textContent.trim())) cio.observe(el);
    });
  }

  // 카드 스프링 틸트 (마우스 위치 따라 기울고, 떼면 감쇠하며 복귀)
  if (!rm && matchMedia('(hover:hover)').matches) {
    document.querySelectorAll('.card, .stat, .vcard').forEach(function(card){
      var img = card.querySelector('img');
      var S = { v: 0, x: 0, tx: 0, rx: 0, ry: 0, trx: 0, try_: 0, raf: null };
      var K = 0.13, D = 0.78;
      var frame = function(){
        S.v += (S.tx - S.x) * K; S.v *= D; S.x += S.v;
        S.rx += (S.trx - S.rx) * 0.16; S.ry += (S.try_ - S.ry) * 0.16;
        var lift = S.x;
        card.style.transform = 'perspective(900px) translate3d(0,' + (-lift * 12).toFixed(2) + 'px,0) rotateX(' + S.rx.toFixed(3) + 'deg) rotateY(' + S.ry.toFixed(3) + 'deg) scale(' + (1 + lift * 0.022).toFixed(4) + ')';
        card.style.boxShadow = lift > 0.004 ? '0 ' + (lift * 26).toFixed(1) + 'px ' + (lift * 52).toFixed(1) + 'px rgba(0,0,0,' + (lift * 0.5).toFixed(3) + ')' : 'none';
        if (img) img.style.transform = 'scale(' + (1 + lift * 0.075).toFixed(4) + ')';
        var settled = Math.abs(S.tx - S.x) < 0.0012 && Math.abs(S.v) < 0.0012 && Math.abs(S.trx - S.rx) < 0.01 && Math.abs(S.try_ - S.ry) < 0.01;
        S.raf = settled ? null : requestAnimationFrame(frame);
      };
      var kick = function(){ if (S.raf == null) S.raf = requestAnimationFrame(frame); };
      card.addEventListener('mouseenter', function(){ S.tx = 1; kick(); });
      card.addEventListener('mousemove', function(ev){
        var r = card.getBoundingClientRect();
        var px = (ev.clientX - r.left) / r.width - 0.5;
        var py = (ev.clientY - r.top) / r.height - 0.5;
        S.try_ = px * 7; S.trx = -py * 7; kick();
      });
      card.addEventListener('mouseleave', function(){ S.tx = 0; S.trx = 0; S.try_ = 0; kick(); });
    });
  }

  // 스크롤 연동 패럴랙스: 임계 감쇠로 휠을 멈춘 뒤에도 잠시 미끄러진다
  var bgw = document.querySelector('[data-parallax]');
  var heroIn = document.querySelector('.hero-in');
  if (!rm && bgw) {
    var ys = scrollY, idle = 0, raf = null;
    var paint = function(y){
      var vh = innerHeight || 1;
      var p = Math.min(1, y / vh);
      bgw.style.transform = 'translate3d(0,' + (y * 0.25).toFixed(1) + 'px,0)';
      bgw.style.filter = 'brightness(' + (1 - p * 0.35).toFixed(3) + ')';
      if (heroIn) {
        heroIn.style.transform = 'translate3d(0,' + (y * 0.18).toFixed(1) + 'px,0)';
        heroIn.style.opacity = String(Math.max(0, 1 - p * 1.3).toFixed(3));
      }
    };
    var loop = function(){
      var y = scrollY;
      ys += (y - ys) * 0.14;
      if (Math.abs(y - ys) < 0.15) ys = y;
      paint(ys);
      // 관찰자가 놓친 요소도 화면에 들어왔으면 재생한다
      if (pending.length) {
        var vh = innerHeight;
        pending.slice().forEach(function(el){
          var r = el.getBoundingClientRect();
          if (r.top < vh * 0.94 && r.bottom > 0) { pending.splice(pending.indexOf(el), 1); play(el); }
        });
      }
      idle = Math.abs(y - ys) > 0.15 ? 0 : idle + 1;
      raf = idle > 90 ? null : requestAnimationFrame(loop);
    };
    var kickLoop = function(){ idle = 0; if (raf == null) raf = requestAnimationFrame(loop); };
    addEventListener('scroll', kickLoop, { passive: true });
    addEventListener('resize', kickLoop);
    raf = requestAnimationFrame(loop);
  }

  // 모바일 메뉴
  var burger = document.querySelector('[data-burger]');
  var mnav = document.querySelector('[data-mnav]');
  if (burger && mnav) {
    burger.addEventListener('click', function(){
      var open = mnav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    mnav.addEventListener('click', function(e){
      if (e.target.closest('a')) {
        mnav.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // 앵커 이동 시 sticky 헤더 높이만큼 보정
  document.addEventListener('click', function(e){
    var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var id = a.getAttribute('href');
    if (!id || id === '#') return;
    var el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    var y = el.getBoundingClientRect().top + scrollY - 76;
    scrollTo({ top: y, behavior: rm ? 'auto' : 'smooth' });
    if (history.replaceState) history.replaceState(null, '', id);
  });

  // 갤러리 라이트박스
  var lb = document.querySelector('[data-lb]');
  if (lb) {
    var lbImg = lb.querySelector('img');
    var last = null;
    document.addEventListener('click', function(e){
      var b = e.target.closest ? e.target.closest('button.shot') : null;
      if (!b) return;
      var img = b.querySelector('img');
      if (!img) return;
      last = b;
      // 썸네일과 따로 원본 파일이 있으면(data-full) 그것을 크게 띄운다.
      lbImg.src = b.getAttribute('data-full') || img.currentSrc || img.src;
      lbImg.alt = img.alt || '';
      lb.classList.add('is-open');
      // 열려 있는 동안에는 보조기기에도 보여야 한다. aria-hidden 을 켠 채로
      // 두면 화면에는 떠 있는데 스크린리더에는 없는 상태가 되고, 그 안의
      // 닫기 버튼에 포커스를 주는 것이라 더 나쁘다.
      lb.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      lb.querySelector('.lb-close').focus();
    });
    function close(){
      lb.classList.remove('is-open');
      lb.setAttribute('aria-hidden', 'true');
      lbImg.removeAttribute('src');
      document.body.style.overflow = '';
      if (last) last.focus();
    }
    lb.addEventListener('click', function(e){
      if (e.target === lb || e.target.closest('.lb-close')) close();
    });
    addEventListener('keydown', function(e){
      if (e.key === 'Escape' && lb.classList.contains('is-open')) close();
    });
  }
})();
`;

/* ─────────────────────────── 섹션 ─────────────────────────── */

function header(d, { base = '' } = {}) {
  // 랜딩페이지에서는 앵커(#about)가 그 페이지에 없다. base를 붙여 홈으로 보낸다.
  const href = (h) => (base && String(h).startsWith('#') ? base + h : h);
  const nav = (d.nav || []).map((n) => `<a href="${url(href(n.href))}">${esc(n.label)}</a>`).join('');
  const mnav = nav;
  const booking = naverBooking(d);
  return `<div class="progress" data-progress></div>
<header class="hdr">
  <div class="hdr-in">
    <a class="brand" href="${url(base || '#top')}">
      ${logoMark(d, 'brand-logo', 26, 98, ' fetchpriority="high"')}
      <span class="brand-div" aria-hidden="true"></span>
      <span class="brand-name">${esc(d.name)}</span>
    </a>
    <nav class="nav" aria-label="주요 메뉴">${nav}</nav>
    <a class="hdr-tel" href="tel:${esc(digits(d.phone))}">${esc(d.phone)}</a>
    <button class="burger" type="button" data-burger aria-expanded="false" aria-controls="mnav" aria-label="메뉴 열기"><span></span></button>
  </div>
  <nav class="mnav" id="mnav" data-mnav aria-label="모바일 메뉴">${mnav}${
    booking ? `<a href="${url(booking)}" target="_blank" rel="noopener">네이버 예약</a>` : ''
  }<a href="tel:${esc(digits(d.phone))}">전화 ${esc(d.phone)}</a></nav>
</header>`;
}

function hero(d, present) {
  const bg = resolveImage(d.hero.image, present);
  // 히어로 배경은 장식 요소다. 캠퍼스 이름은 h1이 이미 말하고 있으므로 alt는 비우고,
  // 이미지가 못 뜰 때 alt 텍스트가 화면 구석에 남지 않게 한다.
  const bgEl = bg
    ? `<div class="hero-bgw" data-parallax><img class="hero-bg" src="${url(bg.src)}" alt="" role="presentation" fetchpriority="high"></div>`
    : `<div class="hero-bgw" data-parallax><div class="hero-bg hero-bg--none" role="presentation"></div></div>`;
  // 히어로에는 버튼을 두지 않는다. 예약 · 전화는 상단바와 하단 퀵바,
  // 그리고 '오시는 길' 섹션에 이미 있어서 첫 화면에서는 문구만 보여 준다.
  return `<section class="hero" id="top">
  ${bgEl}
  <div class="hero-glow" aria-hidden="true"></div>
  <div class="hero-scrim" aria-hidden="true"></div>
  <div class="hero-scrim-b" aria-hidden="true"></div>
  <div class="hero-in">
    ${d.hero.tag ? `<p class="tag" data-reveal="0">${esc(d.hero.tag)}</p>` : ''}
    ${
      d.hero.tagPlain
        ? `<p class="tag-plain" data-reveal="0">${esc(d.hero.tagPlain)}</p>`
        : ''
    }
    <h1 data-reveal="80"><span class="over">${esc(d.hero.over)}${
    d.hero.overStrong ? `<b>${esc(d.hero.overStrong)}</b>` : ''
  }</span>${esc(d.hero.line1)}${
    d.hero.line1 ? '<br>' : ''
  }<span class="lit${d.hero.litBox ? ' lit--box' : ''}">${esc(d.hero.line2)}</span></h1>
    <p class="hero-sub" data-reveal="160">${esc(d.hero.sub)}</p>
  </div>
  <div class="scroll-dot" aria-hidden="true"><i></i></div>
</section>`;
}

function about(d, present) {
  const figs = (d.about.figures || []).map((f) => figure(f, present)).join('');
  const paras = (d.about.paragraphs || []).map((p) => `<p>${rich(p)}</p>`).join('');
  const badges = (d.about.badges || []).map((b) => `<span class="badge">${esc(b)}</span>`).join('');
  // 시안의 학원소개는 흰 배경이고, 작품이 오른쪽 화면 끝까지 닿는다.
  // about.theme 으로 갈라 두어 다른 지점은 지금까지의 어두운 구성을 그대로 쓴다.
  const light = d.about.theme === 'light';
  if (light) {
    return `<section class="sec sec--light about--split" id="about">
  <div class="about-split">
    <div class="about-copy" data-reveal="0">
      <span class="kicker">${esc(d.about.kicker)}</span>
      <h2 class="h2">${rich(d.about.title)}</h2>
      <div style="margin-top:24px">${paras}</div>
      ${badges ? `<div class="badges">${badges}</div>` : ''}
    </div>
    <div class="about-art" data-reveal="120">${figs}</div>
  </div>
</section>`;
  }
  return `<section class="sec" id="about">
  <div class="wrap">
    <div class="about-grid">
      <div class="about-copy" data-reveal="0">
        <span class="kicker">${esc(d.about.kicker)}</span>
        <h2 class="h2">${rich(d.about.title)}</h2>
        <div style="margin-top:24px">${paras}</div>
        ${badges ? `<div class="badges">${badges}</div>` : ''}
      </div>
      <div class="about-figs${
        (d.about.figures || []).length === 1 ? ' about-figs--solo' : ''
      }" data-reveal="120">${figs}</div>
    </div>
  </div>
</section>`;
}

function results(d) {
  if (!d.results?.items?.length) return '';
  const cards = d.results.items
    .map(
      (s, i) => `<article class="stat" data-reveal="${i * 60}">
      ${s.when ? `<span class="stat-when">${esc(s.when)}</span>` : ''}
      ${s.label ? `<span class="stat-label">${esc(s.label)}</span>` : ''}
      <span class="stat-value"${
        String(s.value || '').trim().length >= 4
          ? ' data-len="long"'
          : String(s.value || '').trim().length === 3
            ? ' data-len="mid"'
            : ''
      }>${esc(s.value)}${s.unit ? `<span class="unit">${esc(s.unit)}</span>` : ''}</span>
      ${
        s.detail?.length
          ? `<ul class="stat-detail">${s.detail.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
          : ''
      }
    </article>`
    )
    .join('');
  return `<section class="sec sec--tint" id="results">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(d.results.kicker)}</span>
    <h2 class="h2" data-reveal="40">${esc(d.results.title)}</h2>
    ${d.results.lede ? `<p class="lede" data-reveal="80">${esc(d.results.lede)}</p>` : ''}
    <div class="stats">${cards}</div>
    ${d.results.note ? `<p class="note" data-reveal="0">${esc(d.results.note)}</p>` : ''}
  </div>
</section>`;
}

function passList(d) {
  if (!d.passList?.items?.length) return '';
  // 한 줄씩 45ms 씩 밀어 순서대로 세워지게 한다. 목록이 길어도 지루하지
  // 않도록 지연은 540ms 에서 멈춘다.
  const rows = d.passList.items
    .map(
      (p, i) => `<li data-reveal="${Math.min(i * 45, 540)}" data-fx="flip"><span class="yr">${esc(
        p.year
      )}</span><span class="what">${esc(p.what)}</span>${
        p.who ? `<span class="who">${esc(p.who)}</span>` : ''
      }</li>`
    )
    .join('');
  return `<section class="sec" id="college">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(d.passList.kicker)}</span>
    <h2 class="h2" data-reveal="40">${esc(d.passList.title)}</h2>
    ${d.passList.lede ? `<p class="lede" data-reveal="80">${esc(d.passList.lede)}</p>` : ''}
    <ul class="pass">${rows}</ul>
    ${d.passList.note ? `<p class="note">${esc(d.passList.note)}</p>` : ''}
  </div>
</section>`;
}

/** 누르면 원본이 뜨는 사진. 라이트박스 스크립트가 button.shot 을 찾는다. */
function shotOf(slot, present, ratio) {
  const img = resolveImage(slot, present);
  const grow = ratio ? ` style="flex:${ratio.toFixed(3)} 1 0"` : '';
  if (!img) return `<div class="ph-wrap"${grow}>${imgOnly(slot, present)}</div>`;
  return `<button class="shot" type="button"${grow} aria-label="${esc(
    (slot.caption || '사진') + ' 크게 보기'
  )}">${imgOnly(slot, present)}</button>`;
}

function classesGrid(d, present) {
  const cells = d.classes.groups
    .map((g, i) => {
      // 시안은 사진을 잘라 넣지 않는다. 비율을 지킨 채 띠 안에 담고,
      // 누르면 원본이 뜨도록 갤러리와 같은 버튼으로 감싼다.
      // 사진마다 가로를 제 비율만큼 준다. 그러면 같은 높이로 나란히 서면서도
      // 어디도 잘리지 않는다 — 시안이 그렇게 되어 있다.
      const shots = (g.items || [])
        .map((c) => {
          const im = resolveImage(c.image, present);
          const ratio = im && im.w && im.h ? im.w / im.h : 1.4;
          return shotOf(c.image, present, ratio);
        })
        .join('');
      return `<div class="cg" data-reveal="${(i % 2) * 60}">
      <div class="cg-head">
        <h3 class="cg-name">${esc(g.name)}</h3>
        <span class="cg-range">${esc(g.range)}</span>
      </div>
      <div class="cg-card">
        <div class="cg-shots" data-n="${(g.items || []).length}">${shots}</div>
        <p class="cg-cap">${esc(g.lead)}</p>
      </div>
    </div>`;
    })
    .join('');
  return `<section class="sec sec--tint" id="classes">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(d.classes.kicker)}</span>
    <h2 class="h2" data-reveal="40">${esc(d.classes.title)}</h2>
    ${d.classes.lede ? `<p class="lede lede--mid" data-reveal="80">${esc(d.classes.lede)}</p>` : ''}
    <div class="cgrid">${cells}</div>
  </div>
</section>`;
}

function classes(d, present) {
  if (!d.classes?.groups?.length) return '';
  // 김포 시안은 반마다 '이름 + 학년 / 작품 띠 / 한 줄 설명' 카드를 2열로 세운다.
  // 기존 지점은 반 하나당 설명 카드가 여러 장이라 레이아웃이 다르다. 데이터의
  // classes.layout 으로 갈라 두고, 값이 없으면 지금까지의 모양을 그대로 쓴다.
  if (d.classes.layout === 'grid') return classesGrid(d, present);
  const groups = d.classes.groups
    .map((g, gi) => {
      const cards = (g.items || [])
        .map(
          (c) => `<article class="card">
        ${imgOnly(c.image, present)}
        <div class="card-body">
          <span class="card-eyebrow">${esc(c.eyebrow)}</span>
          <h4 class="card-title">${esc(c.title)}</h4>
          <p class="card-desc">${esc(c.desc)}</p>
        </div>
      </article>`
        )
        .join('');
      return `<div class="class-group" data-reveal="${gi * 60}">
      <div class="class-head">
        <span class="class-no">CLASS ${String(gi + 1).padStart(2, '0')}</span>
        <h3 class="class-name">${esc(g.name)}</h3>
        <span class="class-range">${esc(g.range)}</span>
      </div>
      <p class="class-lead">${esc(g.lead)}</p>
      <div class="cards">${cards}</div>
    </div>`;
    })
    .join('');
  return `<section class="sec sec--tint" id="classes">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(d.classes.kicker)}</span>
    <h2 class="h2" data-reveal="40">${esc(d.classes.title)}</h2>
    ${d.classes.lede ? `<p class="lede" data-reveal="80">${esc(d.classes.lede)}</p>` : ''}
    ${groups}
  </div>
</section>`;
}

function galleries(d, present) {
  if (!d.galleries?.length) return '';
  return d.galleries
    .map((g, gi) => {
      const shots = (g.items || [])
        .map((s) => {
          const cap = s.caption ? `<figcaption>${esc(s.caption)}</figcaption>` : '';
          // 실제 이미지가 있을 때만 라이트박스 버튼으로 감싼다
          if (!resolveImage(s, present)) {
            return `<figure class="fig is-empty">${imgOnly(s, present)}${cap}</figure>`;
          }
          // 썸네일보다 큰 원본이 따로 있으면 누를 때 그것을 띄운다.
          const full = s.full && present.has(s.full) ? ` data-full="/gal/${esc(s.full)}"` : '';
          return `<figure class="fig"><button class="shot" type="button"${full} aria-label="${esc(
            s.caption || '사진 크게 보기'
          )}">${imgOnly(s, present)}</button>${cap}</figure>`;
        })
        .join('');
      return `<section class="sec${gi % 2 ? ' sec--tint' : ''}" id="${esc(g.id)}">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(g.kicker)}</span>
    <h2 class="h2" data-reveal="40">${esc(g.title)}</h2>
    ${g.lede ? `<p class="lede" data-reveal="80">${esc(g.lede)}</p>` : ''}
    <div class="gal" data-reveal="0">${shots}</div>
  </div>
</section>`;
    })
    .join('');
}

/** 짧은 공간 영상. 소리 없이 자동 반복한다(모바일 자동재생 조건이 '음소거 + playsinline').
 * 파일이 gal/ 에 실제로 있을 때만 그린다. */
function film(d, present) {
  const f = d.film;
  if (!f?.src || !present.has(f.src)) return '';
  const poster = f.poster && present.has(f.poster) ? ` poster="/gal/${esc(f.poster)}"` : '';
  return `<section class="sec" id="${esc(f.id || 'tour')}">
  <div class="wrap film">
    <div class="film-copy">
      <span class="kicker" data-reveal="0">${esc(f.kicker || 'Tour')}</span>
      <h2 class="h2" data-reveal="40">${esc(f.title)}</h2>
      ${f.lede ? `<p class="lede" data-reveal="80">${esc(f.lede)}</p>` : ''}
    </div>
    <video class="film-video" src="/gal/${esc(f.src)}"${poster} muted autoplay loop playsinline preload="metadata" aria-label="${esc(f.title)}"></video>
  </div>
</section>`;
}

function process(d) {
  if (!d.process?.steps?.length) return '';
  const steps = d.process.steps
    .map(
      (s, i) => `<div class="step" data-reveal="${i * 50}">
      <span class="step-no">${String(i + 1).padStart(2, '0')}</span>
      <p class="step-name">${esc(s)}</p>
    </div>`
    )
    .join('');
  return `<section class="sec" id="process">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(d.process.kicker)}</span>
    <h2 class="h2" data-reveal="40">${esc(d.process.title)}</h2>
    <div class="steps">${steps}</div>
  </div>
</section>`;
}

function faq(d) {
  if (!d.faq?.items?.length) return '';
  const rows = d.faq.items
    .map(
      (f) => `<details><summary>${esc(f.q)}</summary><div class="ans">${esc(f.a)}</div></details>`
    )
    .join('');
  return `<section class="sec sec--tint" id="faq">
  <div class="wrap">
    <span class="kicker" data-reveal="0">FAQ</span>
    <h2 class="h2" data-reveal="40">${esc(d.faq.title)}</h2>
    ${d.faq.lede ? `<p class="lede" data-reveal="80">${esc(d.faq.lede)}</p>` : ''}
    <div class="faq" data-reveal="0">${rows}</div>
  </div>
</section>`;
}

function visit(d, siblings) {
  const booking = naverBooking(d);
  // 시안은 마지막 카드에 블로그 · 인스타그램만 둔다(네이버 지도는 첫 카드에 이미 있다).
  const social = [
    d.visit.socialNoPlace ? null : d.links.naverPlace && { label: '네이버 지도', href: d.links.naverPlace },
    d.links.blog && { label: '블로그', href: d.links.blog },
    d.links.instagram && { label: '인스타그램', href: d.links.instagram },
  ].filter(Boolean);
  const sibs = (siblings || [])
    .filter((s) => s.slug !== d.slug)
    .map((s) => `<a href="${url(s.href)}"${/^https?:/i.test(s.href) ? ' target="_blank" rel="noopener"' : ''}>${esc(s.label)}</a>`)
    .join('');
  return `<section class="sec visit" id="visit">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(d.visit.kicker || 'Visit')}</span>
    <h2 class="h2" data-reveal="40">${esc(d.visit.title)}</h2>
    <div class="visit-grid">
      <div class="vcard" data-reveal="0">
        <h3>오시는 길</h3>
        <p>${esc(d.address.line1)}<br>${esc(d.address.line2)}</p>
        ${
          d.links.naverPlace
            ? `<a class="more" href="${url(
                d.links.naverPlace
              )}" target="_blank" rel="noopener">네이버 지도로 보기${d.skin === 'ppt' ? '' : ' '}&rarr;</a>`
            : ''
        }
      </div>
      <div class="vcard" data-reveal="60">
        <h3>전화 문의</h3>
        <p class="big">${esc(d.phone)}</p>
        <p>${esc(d.hours.line1)}<br>${esc(d.hours.line2)}</p>
        <a class="more" href="tel:${esc(digits(d.phone))}">바로 전화하기${d.skin === 'ppt' ? '' : ' '}&rarr;</a>
      </div>
      ${
        booking
          ? `<div class="vcard" data-reveal="120">
        <h3>네이버 예약</h3>
        <p>${rich(
          d.visit.booking ||
            '네이버 예약으로 상담 시간을 바로 잡을 수 있습니다. 원하는 날짜와 시간을 선택해 주세요.'
        )}</p>
        <a class="more" href="${url(booking)}" target="_blank" rel="noopener">${esc(
          d.visit.bookingBtn || '네이버로 예약하기'
        )}${d.skin === 'ppt' ? '' : ' '}&rarr;</a>
      </div>`
          : ''
      }
      <div class="vcard" data-reveal="${booking ? 180 : 120}">
        <h3>온라인 상담</h3>
        <p>${rich(d.visit.consult)}</p>
        ${
          // 시안의 '온라인 상담' 카드에는 상담 신청 링크가 없고 블로그 · 인스타그램만
          // 있다. consultBtn 을 빈 문자열로 주면 링크를 뺀다.
          d.visit.consultBtn === ''
            ? ''
            : `<a class="more" href="${url(d.links.consult)}" target="_blank" rel="noopener">${esc(
                d.visit.consultBtn || '상담 신청하기'
              )} &rarr;</a>`
        }
        ${social.length ? `<div class="social">${social
          .map((s) => `<a href="${url(s.href)}" target="_blank" rel="noopener">${esc(s.label)}</a>`)
          .join('')}</div>` : ''}
      </div>
    </div>
  </div>
  <div class="wrap">
    <div class="foot">
      ${logoMark(d, 'foot-logo', 24, 91, ' loading="lazy" decoding="async"')}
      ${sibs ? `<div class="sites"><span style="color:#5A5A5F;font-weight:700">애니톡 캠퍼스</span>${sibs}</div>` : ''}
      <div>&copy; ${new Date().getFullYear()} ANITALK. All rights reserved.</div>
    </div>
  </div>
</section>`;
}

/**
 * 우측 사이드 퀵바 (PC 전용).
 *
 * 일산 캠퍼스와 같은 형태다. 평소에는 아이콘만 보이는 알약이고, 올려 두면
 * 글자가 옆으로 펼쳐진다. 모바일에서는 하단 qbar 가 같은 역할을 하므로
 * 900px 이하에서 숨긴다.
 */
function sideRail(d) {
  const booking = naverBooking(d);
  const I = {
    check: '<path d="M20 6 9 17l-5-5"></path>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>',
    tel: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"></path>',
    map: '<path d="M12 21s-7-5.4-7-11a7 7 0 1 1 14 0c0 5.6-7 11-7 11z"></path><circle cx="12" cy="10" r="2.6"></circle>',
  };
  const icon = (k) =>
    `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
  const item = (href, key, label, pri, blank) =>
    `<a${pri ? ' class="pri"' : ''} href="${url(href)}"${
      blank ? ' target="_blank" rel="noopener"' : ''
    }>${icon(key)}<span>${esc(label)}</span></a>`;

  const items = [
    // 합격실적 섹션이 없는 사이트(일산 주니어 · 성인취미)는 그 자리를 작품으로 보낸다.
    d.results?.items?.length
      ? item('#results', 'check', '합격실적', false, false)
      : (d.galleries || []).some((g) => g.id === 'works') && item('#works', 'check', '작품', false, false),
    booking && item(booking, 'chat', '예약상담', true, true),
    item(`tel:${digits(d.phone)}`, 'tel', '전화문의', false, false),
    d.links?.naverPlace && item(d.links.naverPlace, 'map', '오시는 길', false, true),
  ].filter(Boolean);

  return `<aside class="rail" aria-label="빠른 메뉴">
  ${items.join('\n  ')}
</aside>`;
}

function quickBar(d) {
  const primary = d.hero.ctas?.[0];
  const booking = naverBooking(d);
  // 모바일 하단 바는 엄지 하나로 닿는 자리다. 전환되는 행동만 셋 남긴다.
  return `<div class="qbar">
  ${booking ? `<a class="pri" href="${url(booking)}" target="_blank" rel="noopener">네이버 예약</a>` : ''}
  <a href="tel:${esc(digits(d.phone))}">전화 문의</a>
  ${primary ? `<a href="${url(primary.href)}"${/^https?:/i.test(primary.href) ? ' target="_blank" rel="noopener"' : ''}>${esc(
    d.quickBar?.primary || '상담 신청'
  )}</a>` : ''}
</div>`;
}

/* ─────────────────────── 구조화 데이터 ─────────────────────── */

/** "Mo-Fr 13:00-22:00" 같은 축약 표기를 OpeningHoursSpecification 으로 편다. */
function hoursSpec(lines) {
  const DAY = {
    Mo: 'Monday', Tu: 'Tuesday', We: 'Wednesday', Th: 'Thursday',
    Fr: 'Friday', Sa: 'Saturday', Su: 'Sunday',
  };
  const ORDER = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  return (lines || [])
    .map((line) => {
      const m = /^([A-Za-z,-]+)\s+(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(String(line).trim());
      if (!m) return null;
      const days = [];
      for (const part of m[1].split(',')) {
        const range = part.split('-');
        if (range.length === 2) {
          // Mo-Fr 처럼 범위로 적힌 것은 요일 순서대로 펼친다.
          const a = ORDER.indexOf(range[0]);
          const b = ORDER.indexOf(range[1]);
          if (a < 0 || b < 0) return null;
          for (let i = a; i <= b; i += 1) days.push(DAY[ORDER[i]]);
        } else if (DAY[part]) {
          days.push(DAY[part]);
        } else {
          return null;
        }
      }
      if (!days.length) return null;
      return { '@type': 'OpeningHoursSpecification', dayOfWeek: days, opens: m[2], closes: m[3] };
    })
    .filter(Boolean);
}

function structuredData(d) {
  const base = d.site.origin;
  const orgId = `${base}/#organization`;
  const org = {
    // LocalBusiness 를 같이 달아야 지역 검색과 AI 답변에서 "동네 학원" 으로 잡힌다.
    '@type': ['EducationalOrganization', 'LocalBusiness'],
    '@id': orgId,
    name: d.name,
    alternateName: d.alternateName || undefined,
    description: d.seo.description,
    url: base + '/',
    telephone: d.phone,
    image: d.hero.image?.remote || undefined,
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'KR',
      addressRegion: d.geo.region,
      addressLocality: d.geo.locality,
      streetAddress: d.address.street,
    },
    parentOrganization: { '@type': 'Organization', name: d.company.name, url: 'https://anitok.com/' },
    sameAs: [d.links.naverPlace, d.links.blog, d.links.instagram].filter(Boolean),
  };

  const spec = hoursSpec(d.hours?.schemaOrg);
  if (spec.length) org.openingHoursSpecification = spec;
  else if (d.hours?.schemaOrg) org.openingHours = d.hours.schemaOrg;

  if (d.links.naverPlace) org.hasMap = d.links.naverPlace;
  if (d.company?.bizNo) {
    org.identifier = { '@type': 'PropertyValue', name: '사업자등록번호', value: d.company.bizNo };
  }
  if (d.geo.lat && d.geo.lng) {
    org.geo = { '@type': 'GeoCoordinates', latitude: d.geo.lat, longitude: d.geo.lng };
  }

  // 실제로 학생이 오는 동네만 areaServed 에 적는다. 없는 지역을 지어내지 않는다.
  const served = [];
  const seen = new Set();
  const push = (name, type) => {
    const key = String(name || '').trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    served.push({ '@type': type, name: key });
  };
  push(d.geo.locality, 'City');
  for (const n of d.local?.nearbyAll || d.local?.nearby || []) push(n.area, 'Place');
  if (served.length) org.areaServed = served;

  // 반 목록은 data 의 classes 를 그대로 옮긴다. GEO 답변에서 "무슨 반이 있냐" 에 바로 쓰인다.
  const courses = (d.classes?.groups || []).flatMap((g) =>
    (g.items || []).map((it) => ({
      '@type': 'Course',
      name: it.title,
      description: it.desc,
      provider: { '@id': orgId },
    }))
  );
  if (courses.length) {
    org.hasOfferCatalog = {
      '@type': 'OfferCatalog',
      name: d.classes?.title || '수업 과목',
      itemListElement: courses,
    };
  }

  const graph = [
    org,
    {
      '@type': 'WebSite',
      '@id': `${base}/#website`,
      url: base + '/',
      name: d.name,
      inLanguage: 'ko-KR',
      publisher: { '@id': orgId },
    },
  ];

  if (d.faq?.items?.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${base}/#faq`,
      mainEntity: d.faq.items.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
  }

  return `<script type="application/ld+json">${jsonld({
    '@context': 'https://schema.org',
    '@graph': graph,
  })}</script>`;
}

function head(d, present) {
  const canonical = d.site.origin + '/';
  const ogImage = resolveImageForMeta(d, present);
  const geoMeta =
    d.geo.lat && d.geo.lng
      ? `<meta name="geo.position" content="${esc(d.geo.lat)};${esc(d.geo.lng)}">
<meta name="ICBM" content="${esc(d.geo.lat)}, ${esc(d.geo.lng)}">`
      : '';
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(d.seo.title)}</title>
<meta name="description" content="${esc(d.seo.description)}">
<meta name="keywords" content="${esc((d.seo.keywords || []).join(', '))}">
<meta name="author" content="${esc(d.name)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/icon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/icon-16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="geo.region" content="${esc(d.geo.regionCode)}">
<meta name="geo.placename" content="${esc(d.geo.placename)}">
${geoMeta}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(d.name)}">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:title" content="${esc(d.seo.ogTitle || d.seo.title)}">
<meta property="og:description" content="${esc(d.seo.ogDescription || d.seo.description)}">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(d.seo.ogTitle || d.seo.title)}">
<meta name="twitter:description" content="${esc(d.seo.ogDescription || d.seo.description)}">
${ogImage ? `<meta name="twitter:image" content="${esc(ogImage)}">` : ''}
${(d.seo.verification || [])
  .map((v) => `<meta name="${esc(v.name)}" content="${esc(v.content)}">`)
  .join('\n')}
${fontHead(d)}
${gaHead(d)}
<meta name="theme-color" content="${esc(d.theme?.accent || '#BD0D16')}">
<link rel="stylesheet" href="/s.css">`;
}

function resolveImageForMeta(d, present) {
  // og:image는 절대 URL이어야 한다. 내려받은 로컬 파일이 실제로 있을 때만
  // 사이트 주소를 붙이고, 없으면 원격 CDN 주소를 그대로 쓴다.
  const img = resolveImage(d.hero?.image, present);
  if (!img) return '';
  return img.kind === 'local' ? d.site.origin + img.src : img.src;
}

/* ───────────────────── 지역 · 과목 랜딩페이지 ─────────────────────
 * data/<slug>.json 의 local 블록과 _shared.json 의 localSubjects 를 곱해
 * "목동만화학원", "화곡만화학원" 같은 검색어 하나에 정확히 답하는 페이지를 만든다.
 *
 * 얇은 문지기(doorway) 페이지가 되지 않도록, 각 페이지는 과목 고유의 설명 +
 * 그 캠퍼스의 실제 반 편성 · 합격 실적 · 주소 · 전화를 함께 싣는다.
 * ───────────────────────────────────────────────────────────────── */

/** local 설정을 실제 페이지 목록으로 펼친다. build 와 렌더러가 같은 목록을 본다. */
export function localPages(d) {
  const loc = d.local;
  if (!loc || !d.localSubjects) return [];
  const q = loc.qualifier ? `${loc.qualifier} ` : '';
  const make = (area, areaSlug, key, note) => {
    const sub = d.localSubjects[key];
    if (!sub) return null;
    return {
      slug: `${areaSlug}-${key}`,
      area,
      subjectKey: key,
      subject: sub,
      // 검색어 그대로가 제목이 된다. 예) 목동만화학원 / 신정 취미 웹툰학원
      keyword: q ? `${area} ${q}${sub.suffix}` : `${area}${sub.suffix}`,
      note: note || '',
    };
  };
  const main = (loc.subjects || [])
    .map((k) => make(loc.area, loc.areaSlug, k, loc.note))
    .filter(Boolean);

  // 인근 동네 페이지는 같은 과목의 대표 페이지와 본문이 거의 같다. 바뀌는 것은
  // 동네 이름과 note 한 줄뿐이라 실측하면 88~90% 가 겹친다. 구글은 이런 묶음을
  // 도어웨이 페이지로 보고, 잘해야 하나만 남기고 나머지를 걸러낸다.
  //
  // 그래서 그 동네만의 내용(intro·points)이 실제로 있을 때만 독립 페이지로 두고,
  // 없으면 canonical 을 대표 페이지로 넘긴다. 방문자에게는 그대로 보이고,
  // 검색엔진에는 신호가 대표 페이지 하나로 모인다. nearby 항목에 intro 를
  // 채워 넣는 순간 자동으로 제 주소를 되찾는다.
  const bySubject = new Map(main.map((p) => [p.subjectKey, p]));
  const near = (loc.nearby || [])
    .map((n) => {
      const p = make(n.area, n.slug, n.subject, n.note);
      if (!p) return null;
      p.intro = n.intro || null;
      p.points = n.points || null;
      const parent = bySubject.get(n.subject);
      const unique = Boolean((n.intro && n.intro.length) || (n.points && n.points.length));
      p.canonicalSlug = !unique && parent ? parent.slug : p.slug;
      return p;
    })
    .filter(Boolean);

  return [...main, ...near];
}

/** 캠퍼스의 반 편성을 한 줄짜리 목록으로 압축한다(랜딩페이지용). */
function classLines(d) {
  const out = [];
  for (const g of d.classes?.groups || []) {
    for (const it of g.items || []) {
      out.push({ k: g.name, v: it.title, m: it.eyebrow || g.range || '' });
    }
  }
  return out;
}

function resultLines(d) {
  return (d.results?.items || []).map((r) => ({
    k: r.when || '',
    v: `${r.label} — ${r.value}${r.unit ? ' ' + r.unit : ''}`,
    m: (r.detail || []).join(' · '),
  }));
}

function lpJsonLd(d, page, others) {
  const home = d.site.origin + '/';
  const here = `${d.site.origin}/${page.slug}`;
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: d.name, item: home },
      { '@type': 'ListItem', position: 2, name: page.keyword, item: here },
    ],
  };
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: (page.subject.faq || []).map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  void others;
  return `<script type="application/ld+json">${jsonld(crumbs)}</script>
<script type="application/ld+json">${jsonld(faq)}</script>`;
}

function lpFoot(d) {
  return `<section class="sec visit">
  <div class="wrap">
    <div class="foot">
      ${logoMark(d, 'foot-logo', 24, 91, ' loading="lazy" decoding="async"')}
      <div class="sites"><a href="/">${esc(d.name)}</a><a href="${url(
    d.links.naverPlace
  )}" target="_blank" rel="noopener">네이버 지도</a></div>
      <div>${esc(d.address.line1)} ${esc(d.address.line2)} | ${esc(d.phone)}</div>
      <div>&copy; ${new Date().getFullYear()} ANITALK. All rights reserved.</div>
    </div>
  </div>
</section>`;
}

export function renderLocal(d, page, { pages = [], present = new Set() } = {}) {
  const booking = naverBooking(d);
  const canonical = `${d.site.origin}/${page.canonicalSlug || page.slug}`;
  const ogImage = resolveImageForMeta(d, present);
  const s = page.subject;
  const title = `${page.keyword} | ${d.name}`;
  const 을를 = 조사(page.keyword, '을', '를');
  const desc = `${page.keyword}${을를} 찾고 계신가요? ${s.lede} ${d.address.line1} ${
    d.address.line2
  } · ${d.phone}`.slice(0, 155);
  const kw = [
    ...new Set(
      [
        page.keyword,
        ...(s.aliases || []).map((a) => `${page.area}${a}`),
        d.name,
        d.alternateName,
      ].filter(Boolean)
    ),
  ].join(', ');

  const cls = classLines(d);
  const res = resultLines(d);
  const others = pages.filter((p) => p.slug !== page.slug);

  return `<!DOCTYPE html>
<html lang="ko"${d.skin ? ` data-skin="${esc(d.skin)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="keywords" content="${esc(kw)}">
<meta name="author" content="${esc(d.name)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/icon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/icon-16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="geo.region" content="${esc(d.geo.regionCode)}">
<meta name="geo.placename" content="${esc(d.geo.placename)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(d.name)}">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
${ogImage ? `<meta name="twitter:image" content="${esc(ogImage)}">` : ''}
${fontHead(d)}
<meta name="theme-color" content="${esc(d.theme?.accent || '#BD0D16')}">
<link rel="stylesheet" href="/s.css">
${lpJsonLd(d, page, others)}
${gaHead(d)}
</head>
<body>
${header(d, { base: '/' })}
<main>
<section class="lp-head" id="top">
  <div class="wrap">
    <nav class="crumb" aria-label="현재 위치">
      <a href="/">${esc(d.name)}</a><span aria-hidden="true">›</span><span>${esc(page.keyword)}</span>
    </nav>
    <span class="kicker">${esc(s.kicker)}</span>
    <h1 class="lp-h1">${esc(page.area)} <span class="lit">${esc(
    page.keyword.slice(page.area.length).trim()
  )}</span><br>${esc(d.name)}</h1>
    <p class="lp-sub">${esc(s.lede)}</p>
    <div class="cta-row">
      ${booking ? `<a class="btn btn--solid" href="${url(booking)}" target="_blank" rel="noopener">네이버 예약 →</a>` : ''}
      <a class="btn btn--ghost" href="tel:${esc(digits(d.phone))}">${esc(d.phone)}</a>
    </div>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <span class="kicker" data-reveal="0">About</span>
    <h2 class="h2" data-reveal="40">${esc(page.area)}에서 ${esc(s.label)}${조사(
      s.label,
      '을',
      '를'
    )} 배운다면</h2>
    <div class="prose" style="margin-top:26px" data-reveal="80">
      ${(page.intro && page.intro.length ? page.intro : s.intro || [])
        .map((t) => `<p>${esc(t)}</p>`)
        .join('')}
      <p>${page.note ? esc(page.note) + ' ' : ''}${esc(d.name)}${조사(
    d.name,
    '은',
    '는'
  )} ${esc(d.address.line1)} ${esc(
    d.address.line2
  )}에 있습니다. 상담은 ${esc(d.hours.line1)}, ${esc(d.hours.line2)}에 받습니다.</p>
    </div>
    <ul class="lp-points" data-reveal="0">
      ${(page.points && page.points.length ? page.points : s.points || [])
        .map((p) => `<li><b>${esc(p.t)}</b><span>${esc(p.d)}</span></li>`)
        .join('')}
    </ul>
  </div>
</section>

${
  cls.length
    ? `<section class="sec sec--tint">
  <div class="wrap">
    <span class="kicker" data-reveal="0">Class</span>
    <h2 class="h2" data-reveal="40">${esc(d.shortName)}에서 운영하는 반</h2>
    <p class="lede" data-reveal="80">${esc(page.keyword)}${을를} 찾아오신 분들이 실제로 등록하는 반입니다.</p>
    <ul class="lp-list" data-reveal="0">
      ${cls
        .slice(0, 6)
        .map(
          (c) =>
            `<li><span class="k">${esc(c.k)}</span><span class="v">${esc(
              c.v
            )}</span><span class="m">${esc(c.m)}</span></li>`
        )
        .join('')}
    </ul>
    <p class="note">반 편성과 진도는 첫 상담에서 지금 실력을 보고 정합니다.</p>
  </div>
</section>`
    : ''
}

<section class="sec sec--tint">
  <div class="wrap">
    <span class="kicker" data-reveal="0">FAQ</span>
    <h2 class="h2" data-reveal="40">${esc(page.keyword)} 자주 묻는 질문</h2>
    <div class="faq" data-reveal="0">
      ${(s.faq || [])
        .map(
          (f) =>
            `<details><summary>${esc(f.q)}</summary><div class="ans">${esc(f.a)}</div></details>`
        )
        .join('')}
    </div>
  </div>
</section>

<section class="sec lp-cta">
  <div class="wrap">
    <span class="kicker" data-reveal="0">Visit</span>
    <h2 class="h2" data-reveal="40">상담 · 예약 안내</h2>
    <p class="lede" data-reveal="80">${esc(d.address.line1)} ${esc(d.address.line2)}<br>${esc(
    d.hours.line1
  )} · ${esc(d.hours.line2)}</p>
    <div class="cta-row" data-reveal="120">
      ${booking ? `<a class="btn btn--solid" href="${url(booking)}" target="_blank" rel="noopener">네이버 예약 →</a>` : ''}
      <a class="btn btn--ghost" href="tel:${esc(digits(d.phone))}">전화 ${esc(d.phone)}</a>
      ${
        d.links?.consult
          ? `<a class="btn btn--ghost" href="${url(
              d.links.consult
            )}" target="_blank" rel="noopener">온라인 상담</a>`
          : ''
      }
    </div>
  </div>
</section>

${
  others.length
    ? `<section class="sec">
  <div class="wrap">
    <span class="kicker" data-reveal="0">More</span>
    <h2 class="h2" data-reveal="40">다른 지역 · 과목 안내</h2>
    <div class="lp-links" data-reveal="0">
      <a href="/">${esc(d.shortName)} 홈</a>
      ${others.map((p) => `<a href="/${esc(p.slug)}">${esc(p.keyword)}</a>`).join('')}
    </div>
  </div>
</section>`
    : ''
}
</main>
${lpFoot(d)}
${quickBar(d)}
<script src="/s.js" defer></script>
</body>
</html>
`;
}

/* ─────────────────── 공유 에셋 (s.css · s.js) ───────────────────
 * 예전에는 페이지마다 CSS/JS를 통째로 인라인했다. 지역 랜딩페이지가 생기면서
 * 같은 20KB를 페이지 수만큼 복사하게 되어, 파일 둘로 빼고 전부 공유한다.
 * 두 번째 페이지부터는 브라우저 캐시에서 바로 나온다.
 * ───────────────────────────────────────────────────────────── */

const LOGO_WORD_CSS = `
.logo-word{display:inline-flex;flex-direction:column;align-items:flex-start;color:#FFFFFF;line-height:1;filter:none;height:auto;width:auto}
.logo-word b{font-size:22px;font-weight:900;letter-spacing:-.01em;line-height:.9}
.logo-word small{display:block;width:0;min-width:100%;margin-top:3px}
.logo-word svg{display:block;width:100%;height:auto;overflow:visible}
.logo-word text{font-size:9.9px;font-weight:700;letter-spacing:0;fill:currentColor;text-rendering:geometricPrecision}
.foot .logo-word{opacity:.85;margin-bottom:24px}
`;

const JUNIOR_CSS = `
/* ════════════════════ 일산 반 사이트(주니어 · 성인취미) — 흰 바탕 · 주황 · 빨강 ════════════════════
 * 흰 바탕에 빨강(상단바 · 버튼 · 강조 판)과 주황(소제목 · 단계 번호 · 선)을 포인트로 쓴다.
 * 대부분 색 토큰만 바꾸고, 기본 CSS 에 박힌 밝은 회색 글자(#D6D6D8 등)만 따로 짙게 덮는다.
 * 작은 글자에 쓰는 주황은 흰 바탕 대비 4.5:1 을 넘는 #C2410C, 선 · 장식은 밝은 #F26B1D. */
html:is([data-skin=junior],[data-skin=hobby]){--bg:#FFFFFF;--ink:#17171B;--panel:#FFF6EF;--panel-2:#FFFFFF;--line:#F0E2D6;--line-2:#E3CDBB;
  --muted:#55555D;--muted-2:#6B6B73;--accent-lit:#C2410C;--orange:#F26B1D}
html:is([data-skin=junior],[data-skin=hobby]) .hero{color:#FFFFFF}
html:is([data-skin=junior],[data-skin=hobby]) .hero-glow{display:none}
html:is([data-skin=junior],[data-skin=hobby]) .about-copy p,html:is([data-skin=junior],[data-skin=hobby]) .badge,
html:is([data-skin=junior],[data-skin=hobby]) .vcard p,html:is([data-skin=junior],[data-skin=hobby]) .social a,
html:is([data-skin=junior],[data-skin=hobby]) .lp-links a,html:is([data-skin=junior],[data-skin=hobby]) .prose p,
html:is([data-skin=junior],[data-skin=hobby]) .lp-sub{color:#3A3A42}
html:is([data-skin=junior],[data-skin=hobby]) .vcard a.more,html:is([data-skin=junior],[data-skin=hobby]) .social a:hover,
html:is([data-skin=junior],[data-skin=hobby]) .foot .sites a:hover,html:is([data-skin=junior],[data-skin=hobby]) .lp-links a:hover,
html:is([data-skin=junior],[data-skin=hobby]) .crumb a:hover{color:var(--ink)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-shots,html:is([data-skin=junior],[data-skin=hobby]) .cg-shots>*{background:#F6EEE6}
html:is([data-skin=junior],[data-skin=hobby]) .cg-card,html:is([data-skin=junior],[data-skin=hobby]) .vcard,
html:is([data-skin=junior],[data-skin=hobby]) .step{box-shadow:0 8px 26px rgba(120,60,20,.07)}
html:is([data-skin=junior],[data-skin=hobby]) .qbar{background:var(--line)}
html:is([data-skin=junior],[data-skin=hobby]) .qbar a{background:#FFFFFF;color:var(--ink)}
html:is([data-skin=junior],[data-skin=hobby]) .qbar a.pri{background:var(--accent);color:var(--on-accent)}
html:is([data-skin=junior],[data-skin=hobby]) .foot .logo-word{color:var(--ink)}
/* 주황 포인트: 소제목 앞 짧은 선, 단계 카드 윗선, 반 카드 윗선, 배지 테두리 */
html:is([data-skin=junior],[data-skin=hobby]) .kicker::before{content:"";display:inline-block;vertical-align:middle;width:22px;height:3px;border-radius:2px;background:var(--orange);margin:-2px 10px 0 0}
html:is([data-skin=junior],[data-skin=hobby]) .step{border-top:3px solid var(--orange)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-card{border-top:3px solid var(--orange)}
html:is([data-skin=junior],[data-skin=hobby]) .badge{border-color:#F7C6A3;background:#FFF6EF}
/* 빨강 포인트: FAQ 의 Q, 오시는 길 카드 제목 */
html:is([data-skin=junior],[data-skin=hobby]) .faq summary::before{color:var(--accent)}
html:is([data-skin=junior],[data-skin=hobby]) .faq details[open] summary{color:var(--accent)}
/* ── 고급스럽게: 색은 줄이고 여백 · 글자 크기 · 가는 선으로 정돈한다 ──
 * 빨강은 전화 버튼 · 예약 · Q 처럼 '누를 것'에만, 주황은 소제목 선 · 단계 번호에만.
 * 그림자와 진한 바탕색을 걷고 1px 선과 넓은 여백으로 구획한다. */
html:is([data-skin=junior],[data-skin=hobby]){--panel:#F8F6F3;--line:#ECE7E1;--line-2:#DDD5CC;--pad-y:clamp(110px,13vw,190px)}
html:is([data-skin=junior],[data-skin=hobby]) .hdr{background:rgba(255,255,255,.94);color:var(--ink);box-shadow:none;border-bottom:1px solid var(--line);
  backdrop-filter:saturate(1.4) blur(14px);-webkit-backdrop-filter:saturate(1.4) blur(14px)}
html:is([data-skin=junior],[data-skin=hobby]) .hdr .logo-word{color:var(--accent)}
html:is([data-skin=junior],[data-skin=hobby]) .brand-div{opacity:.25}
html:is([data-skin=junior],[data-skin=hobby]) .nav a{font-weight:500;color:#3A3A42}
html:is([data-skin=junior],[data-skin=hobby]) .nav a:hover{color:var(--ink)}
html:is([data-skin=junior],[data-skin=hobby]) .hdr-tel{background:var(--accent);color:#FFFFFF;font-weight:700;letter-spacing:.01em}
html:is([data-skin=junior],[data-skin=hobby]) .burger{border-color:var(--line-2);color:var(--ink)}
html:is([data-skin=junior],[data-skin=hobby]) .mnav{background:#FFFFFF;color:var(--ink);border-top:1px solid var(--line)}
html:is([data-skin=junior],[data-skin=hobby]) .mnav a{border-bottom-color:var(--line)}
/* 히어로: 빨간 판을 걷고 큰 흰 글자 하나로. 위에 가는 주황 선 + 작은 영문 레이블 */
html:is([data-skin=junior],[data-skin=hobby]) .hero-bg{height:100%;animation:none;transform:none}
/* 취미반 첫 화면은 영상에서 뽑은 장면이라 크게 키우면 거칠다. 살짝 흐리고 어둡게 깔아 배경으로만 쓴다. */
html[data-skin=hobby] .hero-bg{filter:blur(3px) saturate(.9) brightness(.82);transform:scale(1.04)}
html:is([data-skin=junior],[data-skin=hobby]) .hero-scrim{background:linear-gradient(90deg,rgba(10,8,6,.78) 0%,rgba(10,8,6,.45) 48%,rgba(10,8,6,.08) 100%)}
html:is([data-skin=junior],[data-skin=hobby]) .hero-scrim-b{background:linear-gradient(180deg,rgba(0,0,0,.15) 0%,rgba(0,0,0,0) 40%,rgba(0,0,0,.55) 100%)}
html:is([data-skin=junior],[data-skin=hobby]) .hero .tag-plain{display:inline-flex;align-items:center;gap:14px;margin:0 0 22px;font-size:13px;font-weight:600;
  letter-spacing:.18em;color:rgba(255,255,255,.86);text-shadow:none}
html:is([data-skin=junior],[data-skin=hobby]) .hero .tag-plain::before{content:"";width:36px;height:1px;background:var(--orange)}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1{font-size:clamp(36px,5.2vw,76px);line-height:1.12;letter-spacing:-.045em;text-shadow:0 4px 30px rgba(0,0,0,.35)}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1 .over{font-size:.42em;font-weight:400;letter-spacing:-.02em;margin-bottom:18px;opacity:.92}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1 .over b{font-weight:700}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1 .lit--box{background:none;box-shadow:none;padding:0;border-radius:0;color:#FFFFFF;font-weight:800}
html:is([data-skin=junior],[data-skin=hobby]) .hero-sub{margin-top:26px;font-size:clamp(15px,1.3vw,18px);font-weight:400;opacity:.86;letter-spacing:-.01em}
/* 섹션 머리: 크게, 가볍게 */
html:is([data-skin=junior],[data-skin=hobby]) .kicker{font-size:12px;font-weight:600;letter-spacing:.22em;color:var(--accent-lit);margin-bottom:22px}
html:is([data-skin=junior],[data-skin=hobby]) .kicker::before{width:28px;height:1px;margin:-3px 12px 0 0}
html:is([data-skin=junior],[data-skin=hobby]) .h2{font-size:clamp(30px,3.6vw,50px);font-weight:700;letter-spacing:-.045em;line-height:1.22}
html:is([data-skin=junior],[data-skin=hobby]) .lede{font-size:clamp(15px,1.2vw,18px);line-height:1.85;color:var(--muted)}
/* 카드: 그림자 · 굵은 윗선 대신 1px 선과 넉넉한 안쪽 여백 */
html:is([data-skin=junior],[data-skin=hobby]) .cg-card,html:is([data-skin=junior],[data-skin=hobby]) .vcard,html:is([data-skin=junior],[data-skin=hobby]) .step{box-shadow:none;border:1px solid var(--line);border-radius:14px}
html:is([data-skin=junior],[data-skin=hobby]) .cg-card{border-top:1px solid var(--line);transition:border-color .4s ease,transform .6s cubic-bezier(.16,1,.3,1)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-card:hover{border-color:var(--line-2);transform:translateY(-4px)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-name{font-size:clamp(22px,2.2vw,30px);font-weight:700;letter-spacing:-.04em}
html:is([data-skin=junior],[data-skin=hobby]) .cg-range{font-weight:500;letter-spacing:.02em}
html:is([data-skin=junior],[data-skin=hobby]) .cg-cap{padding:22px 24px 24px;font-size:15px;line-height:1.75;color:#3A3A42}
html:is([data-skin=junior],[data-skin=hobby]) .badge{border:1px solid var(--line-2);background:transparent;border-radius:4px;font-weight:500;color:#3A3A42;padding:9px 14px}
html:is([data-skin=junior],[data-skin=hobby]) .about-copy p{font-size:clamp(15px,1.15vw,17px);line-height:1.95}
html:is([data-skin=junior],[data-skin=hobby]) .fig img,html:is([data-skin=junior],[data-skin=hobby]) .gal .fig img{border-radius:10px}
html:is([data-skin=junior],[data-skin=hobby]) .gal .shot img{transition:transform .9s cubic-bezier(.16,1,.3,1)}
html:is([data-skin=junior],[data-skin=hobby]) .gal .shot{overflow:hidden;border-radius:10px}
html:is([data-skin=junior],[data-skin=hobby]) .gal .shot:hover img{transform:scale(1.04)}
html:is([data-skin=junior],[data-skin=hobby]) .gal figcaption{margin-top:12px;font-size:13px;letter-spacing:-.01em}
/* 단계: 상자 대신 가는 윗선 + 큰 숫자 */
html:is([data-skin=junior],[data-skin=hobby]) .steps{gap:0;border-top:1px solid var(--line-2)}
html:is([data-skin=junior],[data-skin=hobby]) .step{border:0;border-right:1px solid var(--line);border-radius:0;background:transparent;padding:30px 22px 8px}
html:is([data-skin=junior],[data-skin=hobby]) .step:last-child{border-right:0}
html:is([data-skin=junior],[data-skin=hobby]) .step-no{font-size:clamp(28px,2.6vw,38px);font-weight:300;letter-spacing:-.02em;color:var(--orange)}
html:is([data-skin=junior],[data-skin=hobby]) .step-name{margin-top:16px;font-size:16px;font-weight:600}
@media (max-width:760px){html:is([data-skin=junior],[data-skin=hobby]) .step{border-right:0;border-bottom:1px solid var(--line);padding:22px 4px}}
/* FAQ · 오시는 길 */
html:is([data-skin=junior],[data-skin=hobby]) .faq summary{padding-block:28px;font-weight:600;font-size:17px}
html:is([data-skin=junior],[data-skin=hobby]) .faq summary::before{top:28px;font-size:15px}
html:is([data-skin=junior],[data-skin=hobby]) .faq summary::after{top:36px}
html:is([data-skin=junior],[data-skin=hobby]) .vcard{padding:clamp(28px,2.6vw,38px)}
html:is([data-skin=junior],[data-skin=hobby]) .vcard h3{letter-spacing:.2em;font-weight:600}
html:is([data-skin=junior],[data-skin=hobby]) .visit{border-top:1px solid var(--line)}
/* ══ 에디토리얼 레이아웃 (design/ilsan-class-sites.md) ══════════════════════ */
html:is([data-skin=junior],[data-skin=hobby]){--ink:#111214;--muted:#5B5B63;--line:#E7E2DC;--wrap:1320px}
/* 1. 첫 화면 좌우 분할: 왼쪽 흰 면 + 큰 제목, 오른쪽 사진(막 없음) */
html:is([data-skin=junior],[data-skin=hobby]) .hero{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,.92fr);height:calc(100svh - 64px);min-height:600px;max-height:940px;
  background:#FFFFFF;color:var(--ink);align-items:stretch;overflow:hidden}
html:is([data-skin=junior],[data-skin=hobby]) .hero-bgw{position:relative;inset:auto;grid-column:2;grid-row:1;overflow:hidden}
html:is([data-skin=junior],[data-skin=hobby]) .hero-bg,html[data-skin=hobby] .hero-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:none;transform:none;animation:none}
html:is([data-skin=junior],[data-skin=hobby]) .hero-glow,html:is([data-skin=junior],[data-skin=hobby]) .hero-scrim,html:is([data-skin=junior],[data-skin=hobby]) .hero-scrim-b,html:is([data-skin=junior],[data-skin=hobby]) .scroll-dot{display:none}
html:is([data-skin=junior],[data-skin=hobby]) .hero-in{grid-column:1;grid-row:1;align-self:center;max-width:none;margin:0;
  padding:0 clamp(28px,5vw,96px) 0 max(var(--pad-x),calc((100vw - var(--wrap)) / 2 + var(--pad-x)))}
html:is([data-skin=junior],[data-skin=hobby]) .hero .tag-plain{color:var(--accent-lit);margin-bottom:28px}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1{color:var(--ink);text-shadow:none;font-size:clamp(38px,4.6vw,68px);line-height:1.12}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1 .over{color:var(--muted);opacity:1;font-size:.4em;margin-bottom:20px}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1 .over b{color:var(--ink)}
html:is([data-skin=junior],[data-skin=hobby]) .hero h1 .lit--box{color:var(--ink)}
html:is([data-skin=junior],[data-skin=hobby]) .hero-sub{color:var(--muted);opacity:1;text-shadow:none;max-width:40ch;line-height:1.7}
@media (max-width:860px){
  html:is([data-skin=junior],[data-skin=hobby]) .hero{grid-template-columns:1fr;height:auto;max-height:none;min-height:0;padding:0}
  html:is([data-skin=junior],[data-skin=hobby]) .hero-bgw{grid-column:1;grid-row:1;height:58svh;min-height:320px}
  html:is([data-skin=junior],[data-skin=hobby]) .hero-in{grid-row:2;padding:40px var(--pad-x) 56px}
}
/* 2. 섹션 머리: 왼쪽 정렬 2단 + 번호 */
html:is([data-skin=junior],[data-skin=hobby]) main{counter-reset:sec}
/* content-visibility 는 style containment 를 걸어 섹션마다 카운터가 새로 시작된다(전부 01). 이 사이트는 섹션이 적어 꺼도 된다. */
html:is([data-skin=junior],[data-skin=hobby]) main>.sec{content-visibility:visible}
html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:clamp(32px,6vw,120px);align-items:end;text-align:left}
html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap>*{grid-column:1/-1}
html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap>.kicker,html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap>.h2{grid-column:1;text-align:left;margin-left:0}
html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap>.lede{grid-column:2;grid-row:1/3;align-self:end;justify-self:end;margin:0;max-width:44ch;text-align:left}
html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap>.kicker::before{counter-increment:sec;content:counter(sec,decimal-leading-zero);width:auto;height:auto;background:none;
  color:var(--orange);font-weight:700;letter-spacing:.06em;margin:0 14px 0 0;vertical-align:baseline}
html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap>.kicker::after{content:"";display:inline-block;vertical-align:middle;width:40px;height:1px;background:var(--line-2);margin:-3px 0 0 14px}
html:is([data-skin=junior],[data-skin=hobby]) .h2{font-size:clamp(34px,4.4vw,62px);line-height:1.15;letter-spacing:-.045em;font-weight:700}
html:is([data-skin=junior],[data-skin=hobby]) .lede{font-size:clamp(15px,1.25vw,18px);line-height:1.85}
@media (max-width:860px){html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap{grid-template-columns:1fr}html:is([data-skin=junior],[data-skin=hobby]) :is(#classes,#works,#gallery,#process,#faq,#visit)>.wrap>.lede{grid-column:1;grid-row:auto;justify-self:start;margin-top:18px}}
/* 3. 반 소개: 상자 없이 큰 사진 + 아래 글 */
html:is([data-skin=junior],[data-skin=hobby]) .cgrid{gap:clamp(48px,5vw,72px) clamp(28px,3vw,48px);margin-top:clamp(48px,5vw,72px)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-card,html:is([data-skin=junior],[data-skin=hobby]) .cg-card:hover{border:0;border-radius:0;background:transparent;box-shadow:none;transform:none}
html:is([data-skin=junior],[data-skin=hobby]) .cg-shots{height:clamp(260px,27vw,400px);border-radius:4px;overflow:hidden;gap:3px;background:#F2EEEA}
html:is([data-skin=junior],[data-skin=hobby]) .cg-shots img{transition:transform .9s cubic-bezier(.16,1,.3,1)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-card:hover .cg-shots img{transform:scale(1.03)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-cap{padding:18px 0 0;font-size:16px;line-height:1.75;color:var(--muted)}
html:is([data-skin=junior],[data-skin=hobby]) .cg-head{margin-bottom:16px}
/* 작품 · 수업 모습 */
html:is([data-skin=junior],[data-skin=hobby]) .gal{gap:clamp(16px,2vw,28px);margin-top:clamp(48px,5vw,72px)}
html:is([data-skin=junior],[data-skin=hobby]) .gal .shot,html:is([data-skin=junior],[data-skin=hobby]) .fig img,html:is([data-skin=junior],[data-skin=hobby]) .gal .fig img{border-radius:4px}
html:is([data-skin=junior],[data-skin=hobby]) .gal figcaption{font-size:12.5px;color:var(--muted-2);margin-top:12px}
/* 4. 리듬: 단계 섹션만 검은 띠 */
html:is([data-skin=junior],[data-skin=hobby]) #process{background:#111214;color:#FFFFFF}
html:is([data-skin=junior],[data-skin=hobby]) #process .h2{color:#FFFFFF}
html:is([data-skin=junior],[data-skin=hobby]) #process .lede{color:#A9A9B0}
html:is([data-skin=junior],[data-skin=hobby]) #process .kicker{color:#F7A26B}
html:is([data-skin=junior],[data-skin=hobby]) #process>.wrap>.kicker::after{background:rgba(255,255,255,.25)}
html:is([data-skin=junior],[data-skin=hobby]) #process .steps{border-top-color:rgba(255,255,255,.2);margin-top:clamp(48px,5vw,72px)}
html:is([data-skin=junior],[data-skin=hobby]) #process .step{border-right-color:rgba(255,255,255,.12);background:transparent}
html:is([data-skin=junior],[data-skin=hobby]) #process .step-name{color:#FFFFFF}
/* 5. FAQ 2단 */
html:is([data-skin=junior],[data-skin=hobby]) #faq>.wrap{grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);align-items:start}
html:is([data-skin=junior],[data-skin=hobby]) #faq>.wrap>.lede{grid-column:1;grid-row:auto;justify-self:start;margin-top:18px}
html:is([data-skin=junior],[data-skin=hobby]) #faq>.wrap>.faq{grid-column:2;grid-row:1/span 4;margin-top:0;border-top:1px solid var(--ink)}
html:is([data-skin=junior],[data-skin=hobby]) #faq .faq details{border-bottom-color:var(--line)}
@media (max-width:860px){html:is([data-skin=junior],[data-skin=hobby]) #faq>.wrap{grid-template-columns:1fr}html:is([data-skin=junior],[data-skin=hobby]) #faq>.wrap>.faq{grid-column:1;grid-row:auto;margin-top:36px}}
/* 8. 버튼 · 배지: 반듯한 사각형 */
html:is([data-skin=junior],[data-skin=hobby]) .hdr-tel{border-radius:2px;padding:10px 18px}
html:is([data-skin=junior],[data-skin=hobby]) .badge{border-radius:2px}
html:is([data-skin=junior],[data-skin=hobby]) .vcard{border-radius:4px}
html:is([data-skin=junior],[data-skin=hobby]) .social a{border-radius:2px}
/* 섹션 띠: 흰 바탕만, 가는 선으로 나눈다 */
html:is([data-skin=junior],[data-skin=hobby]) .sec--tint{background:#FFFFFF}
html:is([data-skin=junior],[data-skin=hobby]) main>.sec+.sec{border-top:1px solid var(--line)}
html:is([data-skin=junior],[data-skin=hobby]) main>#process,html:is([data-skin=junior],[data-skin=hobby]) main>#process+.sec{border-top:0}
/* 공간 영상: 세로 영상이라 글은 왼쪽, 영상은 오른쪽에 세운다 */
.film-copy{text-align:left}.film-copy .lede{margin-left:0;margin-right:0}
.film{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto);gap:clamp(32px,5vw,80px);align-items:center}
.film-video{display:block;width:min(360px,80vw);aspect-ratio:9/16;object-fit:cover;border-radius:16px;background:#111;
  box-shadow:0 18px 50px rgba(0,0,0,.18)}
@media (max-width:760px){.film{grid-template-columns:1fr}.film-video{margin:0 auto}}
`;

const SUB_CSS = `
/* ════════════════════ 일산 반 사이트(주니어 · 성인취미) 공통 ════════════════════ */
/* 작품은 6장이라 3열 두 줄로 딱 떨어지게 둔다. 자동 칸 수면 5+1 로 한 장이 남는다. */
html[data-skin=junior] #works .gal,html[data-skin=hobby] #works .gal,html[data-skin=hobby] #gallery .gal{grid-template-columns:repeat(3,1fr)}
@media (max-width:760px){html[data-skin=junior] #works .gal,html[data-skin=hobby] #works .gal,html[data-skin=hobby] #gallery .gal{grid-template-columns:repeat(2,1fr)}}
/* 반 카드에 사진이 한 장뿐이면 비율대로 두지 않고 칸을 채운다. 남는 자리가 검게 비지 않게. */
html[data-skin=junior] .cg-shots[data-n="1"]>*,html[data-skin=hobby] .cg-shots[data-n="1"]>*{flex:1 1 auto!important}
/* 하단 퀵바는 버튼이 둘이다. 3칸 격자면 한 칸이 빈다. */
html[data-skin=junior] .qbar,html[data-skin=hobby] .qbar{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:1fr}
`;

const PPT_CSS = `
/* ════════════════════ 김포 시안(PPT) 전용 ════════════════════
 * 시안은 1920 화면 기준 고정 크기로 그려져 있다(슬라이드 2000px = 1920 × 1.0417).
 * 슬라이드 픽셀을 재서 1920 기준 px 로 옮겼고, 그보다 좁은 화면에서는 --k 로
 * 같은 비율만큼 줄인다. 이 블록은 skin=ppt 인 지점의 s.css 에만 들어간다. */
html[data-skin=ppt]{--k:clamp(.62px,calc(100vw / 1920),1px);--ppt-w:calc(1325 * var(--k));
  --ppt-orange:#FF6434;--ppt-kicker:#FF8B68;--ppt-line:#7B7B7B;--ppt-navy:#19204E;
  --ppt-card:linear-gradient(147deg,#3B3B3B 4%,#000 68%)}
/* 배경: 화면에 붙은 대각선 그라데이션. 어느 위치로 스크롤해도 시안의 한 장처럼
 * 왼쪽 위가 회색이고 오른쪽 아래로 검게 떨어진다(슬라이드 픽셀에서 147도로 맞췄다). */
html[data-skin=ppt] body{background:#000 linear-gradient(147deg,#3B3B3B 16%,#000 61%) fixed}
html[data-skin=ppt] .sec:not(.sec--light),html[data-skin=ppt] .visit{background:transparent;border-top:0}
html[data-skin=ppt] .wrap{max-width:calc(var(--ppt-w) + 2 * var(--pad-x))}
html[data-skin=ppt] .hdr-in{max-width:calc(var(--ppt-w) + 2 * clamp(16px,3vw,36px))}

/* 로고: 흰 ANITALK + 작은 영문 한 줄 */

/* 섹션 머리: CAREER / 남다른 교육 인사이트 / 설명 — 모든 어두운 섹션이 같다 */
html[data-skin=ppt] .kicker{font-size:calc(28 * var(--k));font-weight:300;letter-spacing:0;text-transform:uppercase;
  color:var(--ppt-kicker);margin-bottom:calc(22 * var(--k));line-height:1.2}
html[data-skin=ppt] .sec:not(.sec--light) .h2{font-size:calc(51 * var(--k));font-weight:800;letter-spacing:-.025em;line-height:1.2;color:#FFFFFF}
html[data-skin=ppt] .sec:not(.sec--light) .lede{font-size:calc(25 * var(--k));font-weight:400;letter-spacing:-.025em;line-height:1.4;
  color:#FFFFFF;margin:calc(8 * var(--k)) auto 0;max-width:none}
html[data-skin=ppt] .sec:not(.sec--light) .wrap>.kicker,html[data-skin=ppt] .sec:not(.sec--light) .wrap>.h2,
html[data-skin=ppt] .sec:not(.sec--light) .wrap>.lede{text-align:center}
html[data-skin=ppt] .sec:not(.sec--light){padding-block:calc(116 * var(--k)) calc(120 * var(--k))}
@media (min-width:901px){
  html[data-skin=ppt] main>.sec:not(.sec--light):not(.visit){min-height:calc(100vh - 64px)}
}

/* 카드 공통: 회색 2px 테두리, 안쪽은 왼쪽 위 회색 → 검정 */
html[data-skin=ppt] .stat,html[data-skin=ppt] .vcard,html[data-skin=ppt] .cg-card{
  background:var(--ppt-card);border:2px solid var(--ppt-line);border-radius:calc(17 * var(--k))}

/* CAREER */
html[data-skin=ppt] .stats{grid-template-columns:repeat(4,1fr);gap:calc(12 * var(--k));margin-top:calc(42 * var(--k))}
html[data-skin=ppt] .stat{min-height:calc(289 * var(--k));padding:calc(52 * var(--k)) calc(27 * var(--k)) calc(30 * var(--k));gap:0;text-align:left}
html[data-skin=ppt] .stat-when,html[data-skin=ppt] .stat-label{font-size:calc(25 * var(--k));font-weight:400;letter-spacing:-.025em;
  color:#A5A5A5;margin:0 0 calc(10 * var(--k))}
html[data-skin=ppt] .stat-when{letter-spacing:0}
html[data-skin=ppt] .stat-value,html[data-skin=ppt] .stat-value[data-len]{font-size:calc(56 * var(--k));font-weight:800;letter-spacing:-.025em;
  line-height:1.05;color:var(--ppt-orange)}
html[data-skin=ppt] .stat-value .unit{font-size:calc(24 * var(--k));font-weight:400;margin-left:calc(4 * var(--k));color:#FFFFFF;letter-spacing:-.025em}
html[data-skin=ppt] .stat-detail{margin:calc(18 * var(--k)) 0 0;gap:0}
html[data-skin=ppt] .stat-detail li{font-size:calc(25 * var(--k));line-height:1.36;color:#FFFFFF;letter-spacing:-.025em}

/* CLASS: 머리 아래 가로줄, 두 반씩 한 줄, 줄 사이에도 가로줄 */
html[data-skin=ppt] #classes .cgrid{grid-template-columns:repeat(2,calc(525 * var(--k)));justify-content:center;
  column-gap:calc(108 * var(--k));row-gap:0;margin-top:calc(30 * var(--k));border-top:1px solid #A5A5A5}
html[data-skin=ppt] #classes .cg{padding:calc(44 * var(--k)) 0 calc(71 * var(--k))}
html[data-skin=ppt] #classes .cg:nth-child(n+3){border-top:1px solid #A5A5A5}
html[data-skin=ppt] #classes .cg:nth-child(n+3)::before{content:none}
html[data-skin=ppt] .cg-head{gap:calc(6 * var(--k));margin-bottom:calc(14 * var(--k));align-items:baseline}
html[data-skin=ppt] .cg-name{font-size:calc(48 * var(--k));font-weight:800;letter-spacing:-.025em;line-height:1.1}
html[data-skin=ppt] .cg-range{font-size:calc(24 * var(--k));font-weight:400;color:#FFFFFF;letter-spacing:-.025em}
html[data-skin=ppt] .cg-card{overflow:hidden}
html[data-skin=ppt] .cg-shots{height:calc(272 * var(--k));gap:0;background:#000}
html[data-skin=ppt] .cg-cap{padding:calc(14 * var(--k)) calc(13 * var(--k)) calc(16 * var(--k));font-size:calc(23 * var(--k));
  line-height:1.3;color:#CCCCCC;letter-spacing:-.04em;background:transparent;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (max-width:900px){html[data-skin=ppt] .cg-cap{white-space:normal}}

/* CAMPUS · STUDENT WORKS: 정사각 5칸, 회색 테두리, 캡션은 흰 글자 가운데 */
html[data-skin=ppt] .gal{grid-template-columns:repeat(5,1fr);gap:calc(14 * var(--k));margin-top:calc(56 * var(--k))}
html[data-skin=ppt] #works .gal{row-gap:calc(8 * var(--k))}
html[data-skin=ppt] #gallery .gal .shot img,html[data-skin=ppt] #works .gal .shot img,
html[data-skin=ppt] #gallery .gal .shot .ph,html[data-skin=ppt] #works .gal .shot .ph{aspect-ratio:1/1;border-radius:calc(17 * var(--k));
  border:3px solid var(--ppt-line);box-sizing:border-box}
html[data-skin=ppt] .gal figcaption{margin-top:calc(10 * var(--k));font-size:calc(25 * var(--k));line-height:1.4;color:#FFFFFF;
  text-align:center;letter-spacing:-.025em}

/* FAQ: 줄 구분선 없이 Q 와 질문, 오른쪽에 가는 흰 꺾쇠 */
html[data-skin=ppt] .faq{border-top:0;margin-top:calc(34 * var(--k))}
html[data-skin=ppt] .faq details{border-bottom:0}
html[data-skin=ppt] .faq summary{padding:calc(38 * var(--k)) calc(60 * var(--k)) calc(38 * var(--k)) calc(27 * var(--k));
  font-size:calc(24 * var(--k));font-weight:400;line-height:1.4;letter-spacing:-.025em;color:#FFFFFF}
html[data-skin=ppt] .faq summary::before{top:calc(38 * var(--k));font-size:calc(24 * var(--k));line-height:1.4;font-weight:800;color:#FFFFFF}
html[data-skin=ppt] .faq summary::after{right:calc(4 * var(--k));top:50%;width:calc(22 * var(--k));height:calc(22 * var(--k));
  margin-top:calc(-16 * var(--k));border-right:2px solid #FFFFFF;border-bottom:2px solid #FFFFFF}
html[data-skin=ppt] .faq details[open] summary::after{margin-top:calc(-4 * var(--k))}
html[data-skin=ppt] .faq .ans{padding:0 calc(27 * var(--k)) calc(40 * var(--k));margin-top:calc(-22 * var(--k));
  font-size:calc(24 * var(--k));line-height:1.4;color:#DADADA;letter-spacing:-.025em}

/* LOCAL: 내용은 그대로. 칩을 감싸던 판은 없애고(2차 수정 요청) 배경 위에 칩만
 * 떠 있게 한다. 머리글이 가운데 정렬이라 칩 줄도 가운데로 모은다. */
html[data-skin=ppt] #local .lp-links{margin:calc(56 * var(--k)) 0 0;padding:0;background:none;
  justify-content:center;gap:calc(12 * var(--k)) calc(12 * var(--k))}
html[data-skin=ppt] #local .lp-links a{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.22);min-height:calc(48 * var(--k));
  padding:0 calc(24 * var(--k));font-size:calc(16 * var(--k));color:#E6E6E6}
html[data-skin=ppt] #local .lp-links a:hover{border-color:var(--ppt-orange);color:#FFFFFF}

/* VISIT */
html[data-skin=ppt] .visit-grid{grid-template-columns:repeat(4,1fr);gap:calc(12 * var(--k));margin-top:calc(53 * var(--k))}
html[data-skin=ppt] #visit .vcard{min-height:calc(284 * var(--k));padding:calc(22 * var(--k)) calc(15 * var(--k)) calc(20 * var(--k));gap:0}
html[data-skin=ppt] #visit .vcard h3{font-size:calc(25 * var(--k));font-weight:400;letter-spacing:-.025em;color:var(--ppt-orange);
  margin:0 0 calc(18 * var(--k));line-height:1.3}
html[data-skin=ppt] #visit .vcard p{font-size:calc(24 * var(--k));line-height:1.35;color:#FFFFFF;letter-spacing:-.025em}
html[data-skin=ppt] #visit .vcard:first-child p{font-weight:700}
html[data-skin=ppt] #visit .vcard .big{font-size:calc(27 * var(--k));font-weight:800;letter-spacing:0}
html[data-skin=ppt] #visit .vcard a.more,html[data-skin=ppt] #visit .vcard .social a{margin-top:auto;padding:0 calc(10 * var(--k));
  height:calc(48 * var(--k));border:2px solid #8C8C8C;border-radius:calc(8 * var(--k));font-size:calc(25 * var(--k));font-weight:400;
  color:#FFFFFF;display:inline-flex;align-items:center;letter-spacing:-.025em;background:transparent}
html[data-skin=ppt] #visit .vcard .social{gap:calc(12 * var(--k))}
html[data-skin=ppt] #visit .vcard .social a{margin-top:0}

/* HERO */
html[data-skin=ppt] .hero{height:calc(100vh - 64px);min-height:calc(640 * var(--k))}
html[data-skin=ppt] .hero-bg{height:100%;animation:none;transform:scale(1.115) translateX(1.94%);object-position:center 13%}
html[data-skin=ppt] .scroll-dot{display:none}
html[data-skin=ppt] .hero{padding-bottom:calc(76 * var(--k))}
html[data-skin=ppt] .hero-glow{display:none}
html[data-skin=ppt] .hero-in{max-width:calc(var(--ppt-w) + 2 * clamp(20px,4vw,56px))}
html[data-skin=ppt] .hero .tag-plain{font-size:calc(37 * var(--k));margin:0 0 calc(8 * var(--k));letter-spacing:0}
html[data-skin=ppt] .hero h1{font-size:calc(38 * var(--k));line-height:1.3}
html[data-skin=ppt] .hero h1 .over{margin-bottom:calc(10 * var(--k))}
html[data-skin=ppt] .hero h1 .lit--box{font-size:calc(62 * var(--k));line-height:1;padding:0 calc(10 * var(--k));
  border-radius:0;display:inline-block;letter-spacing:-.025em}
html[data-skin=ppt] .hero-sub{font-size:calc(32 * var(--k));margin-top:calc(24 * var(--k));letter-spacing:-.025em}

/* 학원소개: 흰 바탕, 남색 글자, 오른쪽 작품은 왼쪽 끝이 흰색으로 풀린다 */
html[data-skin=ppt] .about--split{position:relative;overflow:hidden}
html[data-skin=ppt] .about-split{display:block;position:relative;height:calc(100vh - 64px);min-height:calc(780 * var(--k))}
html[data-skin=ppt] .about-split .about-copy{position:relative;z-index:1;overflow:visible;max-width:none;justify-self:start;
  padding:calc(124 * var(--k)) 0 0 max(var(--pad-x),calc((100vw - var(--ppt-w)) / 2))}
html[data-skin=ppt] .about-art{position:absolute;top:0;right:0;bottom:0;width:calc(1095 * var(--k));min-width:57vw;
  -webkit-mask-image:linear-gradient(90deg,transparent 0,#000 9%);mask-image:linear-gradient(90deg,transparent 0,#000 9%)}
html[data-skin=ppt] .about-art .fig img{object-position:left center}
html[data-skin=ppt] .sec--light .kicker{text-transform:none;font-size:calc(28 * var(--k));color:var(--ppt-navy);margin-bottom:calc(26 * var(--k))}
html[data-skin=ppt] .sec--light .h2{font-size:calc(47 * var(--k));line-height:1.22;letter-spacing:-.03em;color:var(--ppt-navy)}
html[data-skin=ppt] .sec--light .h2 b{color:var(--ppt-navy)}
html[data-skin=ppt] .about-copy>div{margin-top:calc(26 * var(--k)) !important}
html[data-skin=ppt] .sec--light .about-copy p{font-size:calc(20.5 * var(--k));line-height:1.36;letter-spacing:-.025em;color:var(--ppt-navy);
  margin:0 0 calc(14 * var(--k))}
html[data-skin=ppt] .sec--light .about-copy b{color:var(--ppt-navy);font-weight:700}
html[data-skin=ppt] .about-copy .badges{gap:calc(13 * var(--k)) calc(12 * var(--k));margin-top:calc(16 * var(--k));max-width:calc(560 * var(--k))}
html[data-skin=ppt] .sec--light .badge{border:2px solid var(--ppt-navy);border-radius:999px;background:transparent;color:var(--ppt-navy);
  height:calc(44 * var(--k));padding:0 calc(26 * var(--k));display:inline-flex;align-items:center;font-size:calc(23 * var(--k));
  font-weight:400;letter-spacing:-.025em}

/* 좁은 화면: 크기는 기존 모바일 규칙을 따르고 색 · 테두리만 시안을 쓴다 */
@media (max-width:900px){
  html[data-skin=ppt]{--k:.62px}
  html[data-skin=ppt] body{background-attachment:scroll}
  html[data-skin=ppt] .sec:not(.sec--light){background:linear-gradient(160deg,#2E2E2E 0,#000 520px)}
  html[data-skin=ppt] .stats,html[data-skin=ppt] .visit-grid{grid-template-columns:1fr 1fr}
  html[data-skin=ppt] #classes .cgrid{grid-template-columns:1fr;column-gap:0}
  html[data-skin=ppt] .gal{grid-template-columns:repeat(2,1fr)}
  html[data-skin=ppt] .kicker{font-size:15px}
  html[data-skin=ppt] .sec:not(.sec--light) .h2{font-size:28px}
  html[data-skin=ppt] .sec:not(.sec--light) .lede{font-size:15px}
  html[data-skin=ppt] .stat-value,html[data-skin=ppt] .stat-value[data-len]{font-size:34px}
  html[data-skin=ppt] .stat-when,html[data-skin=ppt] .stat-label,html[data-skin=ppt] .stat-detail li,
  html[data-skin=ppt] .gal figcaption,html[data-skin=ppt] .faq summary,html[data-skin=ppt] .faq summary::before,
  html[data-skin=ppt] .faq .ans,html[data-skin=ppt] .cg-cap,html[data-skin=ppt] #visit .vcard h3,
  html[data-skin=ppt] #visit .vcard p,html[data-skin=ppt] #visit .vcard a.more,html[data-skin=ppt] #visit .vcard .social a{font-size:15px}
  html[data-skin=ppt] .stat-value .unit,html[data-skin=ppt] .cg-range{font-size:14px}
  html[data-skin=ppt] .cg-name{font-size:26px}
  html[data-skin=ppt] #visit .vcard .big{font-size:18px}
  html[data-skin=ppt] .cg-shots{height:clamp(170px,46vw,260px)}
  html[data-skin=ppt] #local .lp-links{margin-inline:0}
  html[data-skin=ppt] #local .lp-links a{font-size:13.5px;min-height:44px}
  html[data-skin=ppt] .hero{height:auto;min-height:clamp(520px,92vh,760px)}
  html[data-skin=ppt] .hero .tag-plain{font-size:18px}
  html[data-skin=ppt] .hero h1{font-size:20px}
  html[data-skin=ppt] .hero h1 .lit--box{font-size:31px}
  html[data-skin=ppt] .hero-sub{font-size:16px}
  html[data-skin=ppt] .about-split{height:auto;min-height:0;display:flex;flex-direction:column}
  html[data-skin=ppt] .about-split .about-copy{padding:48px var(--pad-x) 56px}
  html[data-skin=ppt] .about-art{position:relative;width:auto;min-width:0;height:clamp(300px,70vw,460px);order:-1;
    -webkit-mask-image:none;mask-image:none}
  html[data-skin=ppt] .sec--light .kicker{font-size:15px}
  html[data-skin=ppt] .sec--light .h2{font-size:27px}
  html[data-skin=ppt] .sec--light .about-copy p{font-size:15.5px;line-height:1.6}
  html[data-skin=ppt] .sec--light .badge{font-size:14px;height:38px;padding:0 14px}
}
@media (max-width:520px){
  html[data-skin=ppt] .stats,html[data-skin=ppt] .visit-grid{grid-template-columns:1fr}
}
/* 라이트박스: 작은 사진도 '아이콘'처럼 보이지 않게 화면에 맞는 가장 큰 크기로 띄운다. */
html[data-skin=ppt] .lb img{width:min(1200px,92vw);height:min(88vh,1200px);max-width:none;max-height:none;object-fit:contain;border-radius:0}
/* 하단 퀵바: 김포는 버튼이 둘이다. 3칸 격자면 오른쪽 한 칸이 빈 채로 남는다. */
html[data-skin=ppt] .qbar{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:1fr}
`;

const CSS_POST = `
.prose .post-h2{margin:44px 0 16px;font-size:clamp(20px,2.2vw,27px);line-height:1.35}
.prose .post-h2:first-child{margin-top:0}
.prose .post-list{margin:0 0 18px;padding:0 0 0 2px;list-style:none;max-width:72ch}
.prose .post-list li{position:relative;padding-left:16px;margin-bottom:9px;font-size:clamp(15px,1.15vw,17px);line-height:1.85;color:#D6D6D8}
.prose .post-list li::before{content:"";position:absolute;left:0;top:.72em;width:5px;height:5px;border-radius:50%;background:var(--accent-lit)}
.post-index li{align-items:baseline}
.post-index .k{min-width:88px;color:var(--muted-2);font-weight:700}
.post-index .v{flex:1 1 240px;font-weight:700;color:#FFFFFF;border-bottom:1px solid transparent}
.post-index .v:hover{border-bottom-color:var(--accent-lit)}
.post-meta{display:flex;flex-wrap:wrap;gap:16px;margin:18px 0 0;font-size:13px;color:var(--muted-2)}
.prose .post-h3{margin:30px 0 12px;font-size:clamp(17px,1.5vw,19px);line-height:1.45;font-weight:800;letter-spacing:-.03em;color:#FFFFFF}
.prose .post-olist{margin:0 0 18px;padding:0;list-style:none;counter-reset:po;max-width:72ch}
.prose .post-olist li{counter-increment:po;position:relative;padding-left:26px;margin-bottom:9px;font-size:clamp(15px,1.15vw,17px);line-height:1.85;color:#D6D6D8}
.prose .post-olist li::before{content:counter(po) ".";position:absolute;left:0;top:0;font-size:inherit;line-height:inherit;font-weight:800;color:var(--accent-lit);font-variant-numeric:tabular-nums}
.prose .post-tw{margin:0 0 24px;overflow-x:auto;-webkit-overflow-scrolling:touch}
.prose .post-table{border-collapse:collapse;width:100%;min-width:460px;font-size:14.5px}
.prose .post-table th,.prose .post-table td{border:1px solid var(--line);padding:11px 13px;text-align:left;vertical-align:top;word-break:keep-all}
.prose .post-table th{background:var(--panel-2);font-weight:800;color:#FFFFFF;font-size:13.5px}
.prose .post-table td{color:#D6D6D8}
.prose .post-note{margin:0 0 24px;padding:18px 20px;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;max-width:72ch}
.prose .post-note b{display:block;font-size:15px;color:#FFFFFF;margin-bottom:6px}
.prose .post-note p{margin:0;font-size:15px;line-height:1.8;color:#D6D6D8}
.post-toc{margin:0 0 40px;padding:20px 22px;background:var(--panel);border:1px solid var(--line);border-radius:14px;max-width:72ch}
.post-toc b{display:block;font-size:12px;font-weight:800;letter-spacing:.12em;color:var(--muted-2);margin-bottom:12px}
.post-toc ol{margin:0;padding:0;list-style:none;counter-reset:toc}
.post-toc li{margin:0;padding:5px 0;font-size:14.5px;line-height:1.5}
.post-toc li.l2{counter-increment:toc}
.post-toc li.l2 a::before{content:counter(toc) ". ";color:var(--muted-2);font-weight:700}
.post-toc li.l3{padding-left:20px;font-size:13.5px}
.post-toc a{color:#D6D6D8;border-bottom:1px solid transparent}
.post-toc a:hover{border-bottom-color:var(--accent-lit)}
.prose h2[id],.prose h3[id]{scroll-margin-top:84px}
`;

export function siteCss(d) {
  return `${CSS}${CSS_MOBILE}${CSS_POST}${themeCss(d.theme)}${d.brandWord ? LOGO_WORD_CSS : ''}${
    d.skin === 'ppt' ? PPT_CSS : ''
  }${d.skin === 'junior' || d.skin === 'hobby' ? JUNIOR_CSS : ''}${d.skin === 'junior' || d.skin === 'hobby' ? SUB_CSS : ''}\n`;
}

export function siteJs() {
  return `${JS}\n`;
}

/* ─────────────────────────── 404 ─────────────────────────── */

/** 기본 Vercel 404 대신 같은 톤의 페이지. 검색엔진에는 색인하지 않도록 막는다. */
export function render404(d) {
  return `<!DOCTYPE html>
<html lang="ko"${d.skin ? ` data-skin="${esc(d.skin)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>페이지를 찾을 수 없습니다 | ${esc(d.name)}</title>
<meta name="robots" content="noindex, follow">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/icon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/icon-16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${fontHead(d, { preconnect: false })}
<link rel="stylesheet" href="/s.css">
<style>
.nf{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px 24px;gap:20px}
.nf .code{font-size:clamp(56px,10vw,120px);font-weight:800;letter-spacing:-.06em;color:var(--accent)}
.nf p{margin:0;font-size:15px;line-height:1.8;color:var(--muted)}
</style>
${gaHead(d)}
</head>
<body>
<div class="nf">
  <span class="code">404</span>
  <h1 class="h2">페이지를 찾을 수 없습니다</h1>
  <p>주소가 바뀌었거나 삭제된 페이지입니다.<br>${esc(d.name)} 홈으로 돌아가 주세요.</p>
  <div class="cta-row" style="justify-content:center">
    <a class="btn btn--solid" href="/">홈으로 →</a>
    <a class="btn btn--ghost" href="tel:${esc(digits(d.phone))}">${esc(d.phone)}</a>
  </div>
</div>
</body>
</html>
`;
}

/* ─────────────────────────── 진입점 ─────────────────────────── */

function localIndex(d) {
  const pages = localPages(d);
  if (!pages.length) return '';
  const cfg = d.local || {};
  return `<section class="sec sec--tint" id="local">
  <div class="wrap">
    <span class="kicker" data-reveal="0">${esc(cfg.kicker || 'Local')}</span>
    <h2 class="h2" data-reveal="40">${esc(cfg.title || '지역별 · 과목별 안내')}</h2>
    <p class="lede" data-reveal="80">${esc(cfg.lede || '')}</p>
    <div class="lp-links" data-reveal="0">${pages
      .map((p) => `<a href="/${esc(p.slug)}">${esc(p.keyword)}</a>`)
      .join('')}</div>
  </div>
</section>`;
}

export function renderPage(d, { present = new Set(), siblings = [] } = {}) {
  return `<!DOCTYPE html>
<html lang="ko"${d.skin ? ` data-skin="${esc(d.skin)}"` : ''}>
<head>
${head(d, present)}
${structuredData(d)}
</head>
<body>
${header(d)}
<main>
${hero(d, present)}
${about(d, present)}
${results(d)}
${passList(d)}
${classes(d, present)}
${galleries(d, present)}
${film(d, present)}
${process(d)}
${faq(d)}
${localIndex(d)}
</main>
${visit(d, siblings)}
${sideRail(d)}
${quickBar(d)}
<div class="lb" data-lb aria-hidden="true"><button class="lb-close" type="button" aria-label="닫기">&times;</button><img alt=""></div>
<script src="/s.js" defer></script>
</body>
</html>
`;
}

/* ─────────────────── 학원소식(블로그) ───────────────────
 * 지점 홈은 한 장짜리라 "청강대 실기대전 주제" 같은 검색어로 들어올 자리가
 * 없다. 네이버 블로그에 이미 쓴 글을 그대로 옮기면 원문이 먼저 색인돼 있고
 * 네이버 도메인이 더 세서 검색엔진이 둘 중 하나만 남기는데, 남는 건 원문이다.
 * 그래서 옮겨 적지 않고 다시 쓴 글을 여기서 렌더링한다. canonical 을 이 사이트로
 * 거는 것도 그래서 성립한다.
 *
 * 디자인은 지역 랜딩페이지와 같은 클래스를 그대로 쓴다. s.css 에 새 규칙을
 * 넣지 않으므로 여섯 지점의 CSS 파일이 지금과 같은 크기로 남는다.
 * ───────────────────────────────────────────────────────── */

/** 아주 좁은 마크다운만 읽는다. 문단 · ## 소제목 · - 목록 · **굵게** 뿐이다. */
function mdInline(s) {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, t, h) =>
      /^(https?:|\/)/.test(h) ? `<a href="${esc(h)}">${t}</a>` : m
    );
}

function markdown(md) {
  const out = [];
  const toc = [];
  let hn = 0;
  let list = null;   // '- ' 목록
  let olist = null;  // '1. ' 번호 목록
  let quote = null;  // '>' 참고 상자
  let table = null;  // 표
  const flush = () => {
    if (list) { out.push(`<ul class="post-list">${list.join('')}</ul>`); list = null; }
    if (olist) { out.push(`<ol class="post-olist">${olist.join('')}</ol>`); olist = null; }
    if (quote) {
      // <aside> 로 감싸면 본문 추출기(AI 답변 엔진이 쓰는 그 방식)가 통째로
      // 버린다. 실제로 읽어 보니 상자 안의 문장이 사라져 있었다. 인용되려고
      // 하는 일인데 정반대가 된다. blockquote 는 본문으로 남는다.
      // 줄마다 따로 문단을 만든다. 합치면 따로 쓴 인용 두 개가 한 문장처럼
      // 붙어 읽힌다 — 이미 그렇게 쓰고 있는 글이 네 편 있었다.
      // 첫 줄을 **굵게** 로 열면 그 부분만 상자 제목이 된다.
      const lead = quote[0].match(/^\*\*(.+?)\*\*\s*(.*)$/);
      const head = lead ? `<b>${mdInline(lead[1])}</b>` : '';
      const rest = lead ? [lead[2], ...quote.slice(1)] : quote;
      out.push(
        `<blockquote class="post-note">` +
          head +
          rest.filter(Boolean).map((l) => `<p>${mdInline(l)}</p>`).join('') +
          `</blockquote>`
      );
      quote = null;
    }
    if (table) {
      const th = table.head.map((c) => `<th>${mdInline(c)}</th>`).join('');
      const tr = table.rows
        .map((r) => `<tr>${r.map((c) => `<td>${mdInline(c)}</td>`).join('')}</tr>`)
        .join('');
      // 좁은 화면에서 표가 본문을 밀지 않도록 가로 스크롤 상자에 넣는다.
      out.push(
        `<div class="post-tw"><table class="post-table"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`
      );
      table = null;
    }
  };
  const cells = (l) => l.slice(1, -1).split('|').map((c) => c.trim());
  const lines = String(md).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) { flush(); continue; }

    // 표는 머리줄 다음에 | --- | --- | 가 올 때만 표로 본다. 구분줄이 없으면
    // 표로 그리지 않고 문단으로 흘려보낸다(빌드 검사가 먼저 잡는다).
    if (/^\|.*\|$/.test(line)) {
      if (table) { table.rows.push(cells(line)); continue; }
      if (/^\|[\s:|-]+\|$/.test((lines[i + 1] || '').trim())) {
        flush();
        table = { head: cells(line), rows: [] };
        i++;
        continue;
      }
    }
    if (table) flush();

    // 제목에 id 를 달아 목차가 걸리게 한다. 한글 제목을 그대로 id 로 쓰면 같은
    // 낱말이 두 번 나올 때 앵커가 겹치므로 순번을 쓴다.
    if (line.startsWith('## ') || line.startsWith('### ')) {
      flush();
      const level = line.startsWith('### ') ? 3 : 2;
      const text = line.slice(level + 1);
      const id = 's' + ++hn;
      toc.push({ level, id, text: text.replace(/\*\*/g, '') });
      out.push(
        level === 2
          ? `<h2 class="h2 post-h2" id="${id}">${mdInline(text)}</h2>`
          : `<h3 class="post-h3" id="${id}">${mdInline(text)}</h3>`
      );
      continue;
    }
    if (line.startsWith('- ')) {
      if (!list) flush();
      (list = list || []).push(`<li>${mdInline(line.slice(2))}</li>`);
      continue;
    }
    if (/^\d+\.\s/.test(line)) {
      if (!olist) flush();
      (olist = olist || []).push(`<li>${mdInline(line.replace(/^\d+\.\s+/, ''))}</li>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      if (!quote) flush();
      (quote = quote || []).push(line.replace(/^>\s?/, ''));
      continue;
    }
    flush();
    out.push(`<p>${mdInline(line)}</p>`);
  }
  flush();
  return { html: out.join('\n'), toc };
}

// 읽는 시간. 한글 산문은 분당 700자 안팎으로 읽힌다. 마크다운 기호와 주소는
// 읽는 분량이 아니므로 빼고 센다. 부풀리면 첫 줄부터 신뢰를 잃는다.
function readingMinutes(md) {
  const text = String(md)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*|_-]/g, '');
  return Math.max(2, Math.round(text.replace(/\s/g, '').length / 700));
}

function postJsonLd(d, post) {
  const base = d.site.origin;
  const canonical = `${base}/blog/${post.slug}/`;
  const graph = [
    {
      '@type': 'BlogPosting',
      '@id': `${canonical}#article`,
      headline: post.title,
      description: post.description,
      inLanguage: 'ko-KR',
      datePublished: post.date,
      dateModified: post.updated || post.date,
      mainEntityOfPage: canonical,
      author: { '@type': 'Organization', name: d.name, url: base + '/' },
      publisher: { '@id': `${base}/#organization` },
      about: (post.keywords || []).join(', ') || undefined,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: d.name, item: base + '/' },
        { '@type': 'ListItem', position: 2, name: '학원소식', item: `${base}/blog/` },
        { '@type': 'ListItem', position: 3, name: post.title, item: canonical },
      ],
    },
  ];
  if (post.faq?.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${canonical}#faq`,
      mainEntity: post.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
  }
  return `<script type="application/ld+json">${jsonld({ '@context': 'https://schema.org', '@graph': graph })}</script>`;
}

function blogShell(d, { title, description, canonical, keywords = [], jsonLd = '', image = '', body }) {
  return `<!DOCTYPE html>
<html lang="ko"${d.skin ? ` data-skin="${esc(d.skin)}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${keywords.length ? `<meta name="keywords" content="${esc(keywords.join(', '))}">` : ''}
<meta name="author" content="${esc(d.name)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/icon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/icon-16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(d.name)}">
<meta property="og:locale" content="ko_KR">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
${image ? `<meta name="twitter:image" content="${esc(image)}">` : ''}
${fontHead(d)}
<meta name="theme-color" content="${esc(d.theme?.accent || '#BD0D16')}">
<link rel="stylesheet" href="/s.css">
${jsonLd}
${gaHead(d)}
</head>
<body>
${header(d, { base: '/' })}
<main>
${body}
</main>
${lpFoot(d)}
${quickBar(d)}
<script src="/s.js" defer></script>
</body>
</html>
`;
}

export function renderPost(d, post, { posts = [], present = new Set() } = {}) {
  const canonical = `${d.site.origin}/blog/${post.slug}/`;
  const others = posts.filter((p) => p.slug !== post.slug).slice(0, 6);
  const booking = naverBooking(d);
  const { html: prose, toc } = markdown(post.body);
  // 목차는 제목이 셋 이상일 때만 세운다. 두 개짜리 목차는 자리만 차지한다.
  const tocHtml =
    toc.length >= 3
      ? `<nav class="post-toc" aria-label="목차"><b>목차</b><ol>${toc
          .map((t) => `<li class="l${t.level}"><a href="#${t.id}">${esc(t.text)}</a></li>`)
          .join('')}</ol></nav>`
      : '';
  const body = `<section class="lp-head" id="top">
  <div class="wrap">
    <nav class="crumb" aria-label="현재 위치">
      <a href="/">${esc(d.shortName || d.name)}</a><span aria-hidden="true">›</span><a href="/blog/">학원소식</a><span aria-hidden="true">›</span><span>${esc(post.title)}</span>
    </nav>
    <span class="kicker">${esc(post.kicker || '학원소식')}</span>
    <h1 class="lp-h1">${esc(post.title)}</h1>
    <p class="lp-sub">${esc(post.description)}</p>
    <p class="post-meta"><time datetime="${esc(post.date)}">${esc(post.date)}</time><span>읽는 시간 ${readingMinutes(
    post.body
  )}분</span></p>
  </div>
</section>

<article class="sec">
  <div class="wrap">
    ${tocHtml}
    <div class="prose" data-reveal="0">
${prose}
    </div>
  </div>
</article>
${
  post.faq?.length
    ? `<section class="sec sec--tint">
  <div class="wrap">
    <span class="kicker" data-reveal="0">FAQ</span>
    <h2 class="h2" data-reveal="40">자주 묻는 질문</h2>
    <div class="faq" data-reveal="0">${post.faq
      .map((f) => `<details><summary>${esc(f.q)}</summary><div class="ans">${esc(f.a)}</div></details>`)
      .join('')}</div>
  </div>
</section>`
    : ''
}
<section class="sec lp-cta">
  <div class="wrap">
    <span class="kicker" data-reveal="0">Visit</span>
    <h2 class="h2" data-reveal="40">상담 · 예약 안내</h2>
    <p class="lede" data-reveal="80">${esc(d.address.line1)} ${esc(d.address.line2)}<br>${esc(d.hours.line1)} · ${esc(d.hours.line2)}</p>
    <div class="cta-row" data-reveal="120">
      ${booking ? `<a class="btn btn--solid" href="${url(booking)}" target="_blank" rel="noopener">네이버 예약 →</a>` : ''}
      <a class="btn btn--ghost" href="tel:${esc(digits(d.phone))}">전화 ${esc(d.phone)}</a>
    </div>
  </div>
</section>
${
  others.length
    ? `<section class="sec">
  <div class="wrap">
    <span class="kicker" data-reveal="0">More</span>
    <h2 class="h2" data-reveal="40">다른 소식</h2>
    <div class="lp-links" data-reveal="0">
      <a href="/blog/">글 전체 보기</a>
      ${others.map((p) => `<a href="/blog/${esc(p.slug)}/">${esc(p.title)}</a>`).join('')}
    </div>
  </div>
</section>`
    : ''
}`;
  return blogShell(d, {
    title: `${post.title} | ${d.name}`,
    description: post.description,
    canonical,
    keywords: post.keywords || [],
    jsonLd: postJsonLd(d, post),
    image: resolveImageForMeta(d, present),
    body,
  });
}

export function renderBlogIndex(d, posts, { present = new Set() } = {}) {
  const canonical = `${d.site.origin}/blog/`;
  const rows = posts
    .map(
      (p) =>
        `<li><span class="k">${esc(p.date)}</span>` +
        `<a class="v" href="/blog/${esc(p.slug)}/">${esc(p.title)}</a>` +
        `<span class="m">${esc(p.description.slice(0, 58))}…</span></li>`
    )
    .join('');
  const body = `<section class="lp-head" id="top">
  <div class="wrap">
    <nav class="crumb" aria-label="현재 위치">
      <a href="/">${esc(d.shortName || d.name)}</a><span aria-hidden="true">›</span><span>학원소식</span>
    </nav>
    <span class="kicker">Stories</span>
    <h1 class="lp-h1">학원소식</h1>
    <p class="lp-sub">입시 요강과 실기 주제, 수업에서 자주 나오는 질문을 정리했습니다.</p>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <ul class="lp-list post-index" data-reveal="0">${rows}</ul>
  </div>
</section>`;
  return blogShell(d, {
    title: `학원소식 | ${d.name}`,
    description: `${d.name}${조사(d.name, '이', '가')} 정리한 입시 요강 · 실기 주제 · 수업 이야기 ${posts.length}편.`,
    canonical,
    image: resolveImageForMeta(d, present),
    jsonLd: `<script type="application/ld+json">${jsonld({
      '@context': 'https://schema.org',
      '@type': 'Blog',
      '@id': `${canonical}#blog`,
      name: `${d.name} 학원소식`,
      url: canonical,
      inLanguage: 'ko-KR',
      publisher: { '@id': `${d.site.origin}/#organization` },
      blogPost: posts.map((p) => ({
        '@type': 'BlogPosting',
        headline: p.title,
        datePublished: p.date,
        url: `${d.site.origin}/blog/${p.slug}/`,
      })),
    })}</script>`,
    body,
  });
}
