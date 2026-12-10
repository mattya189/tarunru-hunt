import { sniper } from '../../sniper/combat'
export default {
    name:'スナイパー', difficulty:'上級者向け',
    trait:`照準の相手を狙う射撃型。最大溜めは必中。適正距離 ${sniper.idealMin}〜${sniper.idealMax}m で最大威力 ${sniper.focusDamage}。`,
    controls:'「速射」で牽制。「見極めショット」は長押しして射撃、次はタップで装填。構え中は移動・ガード・回避不可。3秒で最大。「仕切り直し」は溜め中の威力の半分（上限300）で撃って退避し、溜めを70ポイント消費。残りは徐々に減る。再使用15秒。「弱点解析」で狙った1体の命中率を上げる。速射後に解析を押すと観測弾、回避後は回避観測。',
  }
