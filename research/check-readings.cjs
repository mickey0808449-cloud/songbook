// 檢查日文歌詞的自動注音，列出需要人工核對的讀音。
// 用法：
//   SONGBOOK_TEST_DEPS=<含 node_modules 的資料夾> node research/check-readings.cjs          只列尚未核過的歌
//   SONGBOOK_TEST_DEPS=... node research/check-readings.cjs --all                          全部重列
//   SONGBOOK_TEST_DEPS=... node research/check-readings.cjs --mark-reviewed "歌名|歌手" ... 核完後登記
// 相依套件（和網站同版本）：npm i --prefix <資料夾> kuroshiro@1.2.0 kuroshiro-analyzer-kuromoji@1.1.0
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.join(__dirname,'..');
const reviewedPath=path.join(__dirname,'readings-reviewed.json');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const songs=JSON.parse(fs.readFileSync(path.join(__dirname,'songs-reviewed.json'),'utf8'));
const reviewed=fs.existsSync(reviewedPath)?JSON.parse(fs.readFileSync(reviewedPath,'utf8')):[];
const keyOf=s=>`${s.title}|${s.artist}`;

const args=process.argv.slice(2);
if(args[0]==='--mark-reviewed'){
  const known=new Set(songs.map(keyOf));
  for(const k of args.slice(1)){
    if(!known.has(k)){console.error('找不到這首歌：'+k);process.exit(1)}
    if(!reviewed.includes(k))reviewed.push(k);
  }
  fs.writeFileSync(reviewedPath,JSON.stringify(reviewed.sort(),null,2)+'\n');
  console.log(`已登記 ${args.length-1} 首，累計 ${reviewed.length} 首核過。`);
  process.exit(0);
}

// 用網站本身的覆寫表與切分邏輯，確保檢查結果和網頁顯示一致。
const src=html.slice(html.indexOf('const JA_READINGS='),html.indexOf('function rubyToSpans'))+
  '\nconst hasKanji=s=>/[一-鿿㐀-䶿々〆0-9０-９]/.test(s);';
const ctx=vm.createContext({});
vm.runInContext(src+'\nthis.splitJaOverrides=splitJaOverrides;this.hasKanji=hasKanji;',ctx);
const {splitJaOverrides,hasKanji}=ctx;

// 歌詞裡常唱成特殊讀法、字典容易選錯的字。字典結果和右邊的常見歌詞讀法不同時就標出來。
const LYRIC_READINGS={
  '身体':'からだ','体':'からだ','運命':'さだめ','永遠':'とわ','宇宙':'そら','未来':'あした','本気':'まじ',
  '地球':'ほし','星':'ほし','故郷':'ふるさと','理由':'わけ','瞬間':'とき','時間':'とき','季節':'とき',
  '強敵':'とも','友':'とも','心':'こころ','想い':'おもい','明日':'あした','今日':'きょう','一人':'ひとり',
  '二人':'ふたり','何':'なに','私':'わたし','僕':'ぼく','貴方':'あなた','君':'きみ','他':'ほか','後':'あと',
  '間':'あいだ','上手':'うま','下手':'へた','生':'なま','風':'かぜ','日':'ひ','方':'ほう','次':'つぎ',
  '詩':'うた','唄':'うた','歌':'うた','夢':'ゆめ','願い':'ねがい','世界':'せかい','現在':'いま','今':'いま',
};
const kata2hira=s=>s.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
const kanjiOnly=s=>/^[一-鿿㐀-䶿々〆]+$/.test(s);

function loadAnalyzer(){
  const dir=process.env.SONGBOOK_TEST_DEPS;
  if(!dir){
    console.error('請設定 SONGBOOK_TEST_DEPS，指向安裝了 kuroshiro-analyzer-kuromoji@1.1.0 的資料夾。');
    process.exit(2);
  }
  const A=require(path.join(dir,'node_modules','kuroshiro-analyzer-kuromoji'));
  const a=new A();
  return a.init().then(()=>a);
}

(async()=>{
  const analyzer=await loadAnalyzer();
  const all=args.includes('--all');
  const targets=songs.filter(s=>s.lang==='ja'&&(s.lyrics||'').trim()&&(all||!reviewed.includes(keyOf(s))));
  if(!targets.length){console.log('沒有待核的日文歌。');return}
  const out=[];
  for(const song of targets){
    const rows=new Map();
    const lines=song.lyrics.split('\n').filter(l=>/[ぁ-んァ-ヶ]/.test(l)&&hasKanji(l));
    for(const line of lines){
      for(const seg of splitJaOverrides(line)){
        if(seg.fixed){
          const base=seg.fixed.map(p=>p[0]).join('');
          if(!rows.has(base))rows.set(base,{reading:seg.kana,flags:['修正表'],line});
          continue;
        }
        if(!hasKanji(seg.text))continue;
        const tokens=await analyzer.parse(seg.text);
        tokens.forEach((t,i)=>{
          const w=t.surface_form;
          if(!hasKanji(w)||rows.has(w))return;
          const reading=t.reading?kata2hira(t.reading):'';
          const flags=[];
          if(!reading)flags.push('字典無讀音');
          if(/[0-9０-９]/.test(w))flags.push('數字');
          const lyr=LYRIC_READINGS[w];
          if(lyr&&lyr!==reading)flags.push(`歌詞常唱${lyr}`);
          const prev=tokens[i-1],next=tokens[i+1];
          if(kanjiOnly(w)&&((prev&&kanjiOnly(prev.surface_form))||(next&&kanjiOnly(next.surface_form))))
            flags.push('漢字被拆開');
          rows.set(w,{reading,flags,line});
        });
      }
    }
    out.push(`## ${song.title}｜${song.artist}`);
    const flagged=[...rows].filter(([,r])=>r.flags.length&&!r.flags.includes('修正表'));
    out.push(flagged.length?'### 需注意':'### 需注意：無');
    for(const [w,r] of flagged)out.push(`- ${w} → ${r.reading||'（空）'}　〔${r.flags.join('、')}〕　${r.line}`);
    out.push('### 全部讀音');
    out.push([...rows].map(([w,r])=>`${w}=${r.reading}${r.flags.includes('修正表')?'*':''}`).join('　'));
    out.push('');
  }
  out.push(`共 ${targets.length} 首。核完後執行：node research/check-readings.cjs --mark-reviewed "歌名|歌手"`);
  console.log(out.join('\n'));
})().catch(e=>{console.error(e);process.exitCode=1});
