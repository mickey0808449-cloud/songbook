const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const src=html.slice(html.indexOf('const furiCache='),html.indexOf('/* ---------- lyric rendering'));
const words={
  '僕ら':[['僕ら','名詞','代名詞','ボクラ']],
  '叩いて笑い合う':[['叩い','動詞','自立','タタイ'],['て','助詞','接続助詞'],
    ['笑い','動詞','自立','ワライ'],['合う','動詞','非自立','アウ']],
  'いかれた':[['いか','動詞','自立'],['れ','動詞','接尾'],['た','助動詞']],
  '知られない':[['知ら','動詞','自立','シラ'],['れ','動詞','接尾'],['ない','助動詞']],
  '食べられない':[['食べ','動詞','自立','タベ'],['られ','動詞','接尾'],['ない','助動詞']],
  '走っても':[['走っ','動詞','自立','ハシッ'],['て','助詞','接続助詞'],['も','助詞','係助詞']],
  '新しくて':[['新しく','形容詞','自立','アタラシク'],['て','助詞','接続助詞']],
  '書きます':[['書き','動詞','自立','カキ'],['ます','助動詞']],
  '会いたい':[['会い','動詞','自立','アイ'],['たい','助動詞']],
  '見に行く':[['見','動詞','自立','ミ'],['に','助詞','格助詞'],['行く','動詞','自立','イク']],
  '拍手を':[['拍手','名詞','一般','ハクシュ'],['を','助詞','格助詞']],
  '学校で':[['学校','名詞','一般','ガッコウ'],['で','助詞','格助詞']],
  '誰かが':[['誰','名詞','代名詞','ダレ'],['か','助詞','副助詞'],['が','助詞','格助詞']],
  'を':[['を','助詞','格助詞']],
  'が':[['が','助詞','格助詞']],
  'は':[['は','助詞','係助詞']],
};
const analyzerFixture={parse:async text=>{assert.ok(words[text],text);return words[text].map(
  ([surface_form,pos,pos_detail_1,reading])=>({surface_form,pos,pos_detail_1,reading}));}};
async function verify(analyzer,k){
  const context=vm.createContext({esc:String,getKuro:async()=>({k,analyzer})});
  vm.runInContext(src,context);
  // Only the real browser uses the template DOM for converted ruby. Preserve it here
  // so this test can inspect the separately generated manual reading output.
  context.rubyToSpans=html=>html;
  const line='僕ら手を叩いて笑い合う';
  assert.match(await context.furi(line),/<span class="rb"><span class="rt">て<\/span>手<\/span>を/u);
  assert.equal(await context.roma(line),'bokura te o tataite waraiau');
  for(const [particle,roman] of [['を','o'],['に','ni'],['で','de'],['が','ga'],['は','wa'],['の','no']]){
    assert.equal(await context.furi('手'+particle),'<span class="rb"><span class="rt">て</span>手</span>'+particle);
    assert.equal(await context.roma('手'+particle),'te '+roman);
  }
  for(const [text,roman] of Object.entries({'いかれた':'ikareta','知られない':'shirarenai','食べられない':'taberarenai',
    '走っても':'hashitte mo','新しくて':'atarashikute','書きます':'kakimasu','会いたい':'aitai',
    '見に行く':'mi ni iku','学校で':'gakkou de','拍手を':'hakushu o','400円':'yonhyakuen',
    '誰かが今涙を':'dare ka ga ima namida o','振り解いて':'furihodoite',
    '滾りが溢れかえって':'tagiri ga afurekaette','愛しさが':'itoshisa ga',
    '剣(つるぎ)は':'tsurugi wa','鈍(なまくら)が':'namakura ga',
    '金(じゅみょう)':'jumyou','誘う':'izanau'})){
    assert.equal(await context.roma(text),roman,text);
  }
  assert.match(await context.furi('誰かが今涙を'),/<span class="rb"><span class="rt">いま<\/span>今<\/span><span class="rb"><span class="rt">なみだ<\/span>涙<\/span>を/u);
  assert.match(await context.furi('振り解いて'),/<span class="rb"><span class="rt">ふ<\/span>振<\/span>り<span class="rb"><span class="rt">ほど<\/span>解<\/span>いて/u);
}
(async()=>{
  await verify(analyzerFixture,{convert:async text=>text});
  if(process.env.SONGBOOK_TEST_DEPS){
    const load=name=>require(path.join(process.env.SONGBOOK_TEST_DEPS,'node_modules',name));
    const A=load('kuroshiro-analyzer-kuromoji'),lib=load('kuroshiro'),K=lib.default||lib;
    const analyzer=new A(),k=new K();await k.init(analyzer);await verify(analyzer,k);
    console.log('Japanese readings: matching production dictionary passed');
  }
  console.log('Japanese readings: ruby, suffixes, particles and compound noun passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
