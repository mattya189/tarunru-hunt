import {
  AnimationClip, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  MeshStandardMaterial, Object3D, PlaneGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildSculptureSigns, createShopAtlas, electronicAds, makeSignUV, stores } from './dotonbori-signs'
import { buildCanal, buildDaySky, mineralTexture, randomSequence, type ReflectedFacade } from './dotonbori-surfaces'

const waterHalfWidth = 8.7
const facadeFront = 31.5
const districtHalfWidth = 100
const sun = new Vector3(-27,58,21).normalize()
const pavers = ['#ac9f88','#a49e91','#b6aea0','#a49e94','#b3a28a']
const walls = ['#dac2a3','#919b9e','#a86958','#ccc7b7','#a6adb7','#b6896d','#d6b284','#777e83']

class Batch {
  private readonly transforms: Object3D[]=[]
  private readonly colors: Color[]=[]
  constructor(private readonly geometry:BufferGeometry, private readonly material:MeshStandardMaterial, private readonly shadow=false) {}

  add(x:number,y:number,z:number,w:number,h:number,d:number,tint:string,yaw=0) {
    const shape=new Object3D()
    shape.position.set(x,y,z)
    shape.scale.set(w,h,d)
    shape.rotation.y=yaw
    shape.updateMatrix()
    this.transforms.push(shape)
    this.colors.push(new Color(tint))
  }

  finish(root:Group,name:string,portable:boolean) {
    if (portable) {
      const pieces=this.transforms.map((shape,index)=>{
        const geometry=this.geometry.clone().applyMatrix4(shape.matrix)
        const {r,g,b}=this.colors[index]
        const colors=new Float32Array(geometry.attributes.position.count*3)
        for(let i=0;i<colors.length;i+=3) colors.set([r,g,b],i)
        geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
        return geometry
      })
      const mesh=new Mesh(mergeGeometries(pieces),this.material.clone())
      mesh.material.vertexColors=true
      mesh.name=name
      root.add(mesh)
      for(const piece of pieces) piece.dispose()
      this.material.dispose()
      this.geometry.dispose()
      return
    }
    const mesh=new InstancedMesh(this.geometry,this.material,this.transforms.length)
    mesh.name=name
    this.transforms.forEach((shape,index)=>{
      mesh.setMatrixAt(index,shape.matrix)
      mesh.setColorAt(index,this.colors[index])
    })
    mesh.castShadow=this.shadow
    mesh.receiveShadow=true
    mesh.computeBoundingSphere()
    root.add(mesh)
  }
}

function makeWholeSceneClip(root:Group) {
  const duration=16
  const tracks=root.animations.flatMap(clip=>clip.tracks.map(track=>{
    const repeat=track.getValueSize()
    const times:number[]=[], values:number[]=[]
    for(let start=0; start<duration; start+=clip.duration) {
      const frames=track.times.length-(start+clip.duration<duration?1:0)
      for(let frame=0; frame<frames; frame++) {
        times.push(start+track.times[frame])
        values.push(...track.values.subarray(frame*repeat,(frame+1)*repeat))
      }
    }
    const repeated=track.clone()
    repeated.times=new Float32Array(times)
    repeated.values=new Float32Array(values)
    return repeated
  }))
  root.animations.unshift(new AnimationClip('浪速道頓堀・全演出',duration,tracks))
}

function ground(root:Group, name:string, width:number, length:number, x:number, y:number, z:number, color:string, map:CanvasTexture, repeat:number) {
  const geometry=new PlaneGeometry(width,length).rotateX(-Math.PI/2)
  const uv=geometry.attributes.uv
  for(let i=0;i<uv.count;i++) {
    const u=uv.getX(i)*width/repeat+(x-width/2)/repeat
    const v=uv.getY(i)*length/repeat-(z+length/2)/repeat
    uv.setXY(i,u,v)
  }
  const surface=new Mesh(geometry,new MeshStandardMaterial({color,map,roughness:.92}))
  surface.position.set(x,y,z)
  surface.name=name
  surface.receiveShadow=true
  root.add(surface)
}

export function buildDotonbori(root: Group, arenaRadius: number, portable = false) {
  const bridgeHalf = arenaRadius+.38
  const random=randomSequence(8319)
  const pick=<T,>(values:readonly T[])=>values[Math.floor(random()*values.length)]
  const unitBox=new BoxGeometry()
  const unitCylinder=new CylinderGeometry(.5,.5,1,10)
  const structural=new Batch(unitBox,new MeshStandardMaterial({roughness:.82}),true)
  const details=new Batch(unitBox,new MeshStandardMaterial({roughness:.79}))
  const blueGlass=new Batch(unitBox,new MeshStandardMaterial({roughness:.31,metalness:.26}))
  const iron=new Batch(unitBox,new MeshStandardMaterial({roughness:.52,metalness:.15}))
  const round=new Batch(unitCylinder,new MeshStandardMaterial({roughness:.56,metalness:.12}))
  const far=new Batch(unitBox,new MeshStandardMaterial({roughness:.93}))
  const paving=mineralTexture(229,true), asphalt=mineralTexture(313,false)

  const bridgeDepth=waterHalfWidth*2+.20
  structural.add(0,-.65,0,bridgeHalf*2,1.25,bridgeDepth,'#ada392')
  ground(root,'戎橋・石張りの橋面',bridgeHalf*2,bridgeDepth,0,.003,0,'#c0b09b',paving,5.5)
  for (const side of [-1,1] as const) {
    // The bridge and both upper banks form one level square. The lower walk sits outside it.
    const walkWidth=3.4
    const promenadeBack=waterHalfWidth+walkWidth
    const bankLength=69-promenadeBack
    ground(root,'橋詰広場と商店街',districtHalfWidth*2,bankLength,0,0,side*(promenadeBack+bankLength/2),'#b0a999',paving,5.5)
    ground(root,'橋詰の舗装',bridgeHalf*2,walkWidth,0,0,side*(waterHalfWidth+walkWidth/2),'#b0a999',paving,5.5)
    ground(root,'商店街の路面',districtHalfWidth*2,5.7,0,.013,side*28.8,'#747477',asphalt,3)
    structural.add(0,-3.02,side*(promenadeBack+.36),districtHalfWidth*2,6,.72,'#918e83')
    structural.add(0,-3.02,side*(waterHalfWidth+walkWidth/2),bridgeHalf*2,6,walkWidth,'#918e83')
    for (const direction of [-1,1]) {
      const span=districtHalfWidth-bridgeHalf
      const x=direction*(bridgeHalf+span/2)
      ground(root,'とんぼり川沿い遊歩道',span,walkWidth,x,-2.03,side*(waterHalfWidth+walkWidth/2),'#bb9b7d',paving,3.7)
      structural.add(x,-3.65,side*(waterHalfWidth+.23),span,3.22,.46,'#7c7470')
      details.add(x,-2.08,side*(waterHalfWidth+.23),span,.14,.53,'#b1a798')
      for(let rail=0;rail<2;rail++) {
        iron.add(x,-1.17-.29*rail,side*(waterHalfWidth+.23),span,.055,.07,'#40494b')
        iron.add(x,.95-.37*rail,side*(waterHalfWidth+walkWidth+.35),span,.065,.087,'#495255')
      }
      for (let ix=bridgeHalf+.3;ix<districtHalfWidth;ix+=2.35) {
        const px=direction*ix
        iron.add(px,-1.56,side*(waterHalfWidth+.23),.105,1.04,.105,'#495359')
        iron.add(px,.54,side*(waterHalfWidth+walkWidth+.35),.125,1.10,.125,'#555b59')
        details.add(px,-2.92,side*(waterHalfWidth-.02),.032,1.5,.023,'#524d45')
      }
      for (let step=0;step<10;step++) {
        const h=(step+1)*.2
        structural.add(direction*(bridgeHalf+5.4-step*.43),-2.04+h/2,side*(waterHalfWidth+2.1),.43,h,2.55,'#a99e8c')
      }
    }
    for(let x=-93;x<=93;x+=3.7) {
      details.add(x,.022,side*29.2,1.20,.012,.083,'#d2bc88')
      if (Math.abs(x)>31) continue
      round.add(x,.011,side*21.4,.31,.022,.31,'#726962')
      details.add(x,.027,side*24.4,2.54,.02,.18,'#c7b68c')
    }
  }

  for (const side of [-1,1]) {
    structural.add(side*(bridgeHalf-.13),.066,0,.30,.13,bridgeDepth,'#999087')
    structural.add(side*(bridgeHalf+.03),-.76,0,.27,.29,bridgeDepth,'#4a5258')
    for(let rail=0;rail<3;rail++) {
      iron.add(side*bridgeHalf,1.18-rail*.26,0,.14-rail*.029,.088,bridgeDepth,'#4e585a')
    }
    for(let z=-8.5;z<=8.6;z+=1.05) {
      iron.add(side*bridgeHalf,.65,z,.12,1.3,.105,'#495354')
      details.add(side*bridgeHalf,.12,z,.24,.13,.27,'#827569')
    }
    for (let span=-8;span<=8;span+=.82) {
      const depth=Math.sqrt(1-(span/8.8)**2)
      details.add(side*(bridgeHalf+.02),-1.1-depth*.25,span,.29,.62-depth*.5,.85,'#8a8071')
    }

    for (const bank of [-1,1]) {
      // Planters and posts communicate the playable boundary to either approach.
      for(let coordinate=-20.7;coordinate<=21;coordinate+=4.6) {
        for (const [x,z] of [[coordinate,bank*(arenaRadius+.64)],[side*(arenaRadius+.67),bank*(Math.abs(coordinate)+9.4)]]) {
          if (Math.abs(x)>23 && Math.abs(z)>23.7) continue
          if (Math.abs(x)<23 && side===1) continue
          if (Math.abs(x)>23 && coordinate<0) continue
          details.add(x,.20,z,Math.abs(x)>23 ? .84 : 2.52,.4,Math.abs(x)>23 ? 2.23 : .80,'#948779')
          details.add(x,.43,z,Math.abs(x)>23 ? .74 : 2.39,.11,Math.abs(x)>23 ? 2.11 : .70,'#5b553e')
          for (let tuft=0;tuft<3;tuft++) {
            const offset=(tuft-1)*.65
            round.add(x+(Math.abs(x)<23?offset:0),.54,z+(Math.abs(x)>23?offset:0),.92,.31,.73,pick(['#52664c','#687948','#747e4e']))
          }
        }
      }
      for(let x=side*26;x*side<90;x+=side*9.4) {
        const z=bank*(waterHalfWidth+5.1)
        round.add(x,.23,z,.41,.46,.41,'#625e54')
        round.add(x,2.16,z,.13,4.2,.13,'#46545b')
        iron.add(x-side*.42,4.17,z,.86,.085,.106,'#46545b')
        details.add(x-side*.84,4.12,z,.52,.13,.35,'#c4bba6')
      }
    }
  }

  const facades:ReflectedFacade[]=[]
  const atlas=createShopAtlas()
  const plaques:BufferGeometry[]=[]
  const plaque=(index:number,x:number,y:number,z:number,w:number,h:number,side:number)=>{
    const face=new PlaneGeometry(w,h)
    makeSignUV(face,...atlas.region(index))
    face.rotateY(side===1?Math.PI:0).translate(x,y,z)
    plaques.push(face)
  }

  for(const side of [-1,1]) {
    for(const x of [-bridgeHalf,bridgeHalf]) {
      structural.add(x,.81,side*(waterHalfWidth-.35),.51,1.62,.65,'#87817c')
      details.add(x,1.66,side*(waterHalfWidth-.35),.61,.12,.74,'#ac9b81')
      plaque(10,x,.91,side*(waterHalfWidth+.002),.47,.28,-side)
    }
  }

  function shop(x:number,width:number,height:number,depth:number,side:-1|1,style:number,sign:number) {
    const z=side*facadeFront
    const close=Math.abs(x)<53
    const shellColor=sign===0 ? '#a74932' : sign===1 ? '#d6aa7d' : style===3 ? '#496578' : pick(walls)
    const shopColor=stores[sign].background
    const structures=close?structural:far
    structures.add(x,height/2,side*(facadeFront+depth/2),width,height,depth,shellColor)
    facades.push({x,width,height,side,wall:shellColor,sign:shopColor})
    if(!close) {
      for(let floor=4.4;floor<height-1;floor+=3) {
        far.add(x,floor,z-side*.05,width*.86,.94,.12,'#657781')
      }
      return
    }

    const front=(offset:number)=>z-side*offset
    const trim=style%2===0 ? '#978675' : '#575d62'
    for (const edge of [-1,1]) {
      details.add(x+edge*(width/2-.20),height/2,front(.12),.35,height,.24,trim)
    }
    details.add(x,height+.18,front(-.16),width+.32,.35,.68,trim)
    const roofHeight=style===3 ? 2.1 : style===4 ? 1.65 : 1.1
    structural.add(x+width*(style===4?.15:0),height+roofHeight/2,side*(facadeFront+depth*.64),
      width*(style===3?.70:.38),roofHeight,depth*.37,'#8f9290')
    round.add(x+width*.22,height+1.22,side*(facadeFront+depth*.55),.08,2.4,.08,'#6a7377')

    const bannerHeight=style===5 ? 2.2 : 1.22
    details.add(x,3.87,front(.20),width*.94,bannerHeight+.25,.47,style===2?'#832d22':trim)
    plaque(sign,x,3.87,front(.445),width*.89,bannerHeight,side)
    const awningWidth=width*.9
    if (style===0 || style===2 || style===5) {
      structural.add(x,2.91,front(.87),awningWidth,.16,1.65,shopColor)
      for(let stripe=0;stripe<12;stripe++) {
        details.add(x+awningWidth*(stripe/12-.458),2.82,front(1.69),awningWidth/12,.23,.10,stripe%2?shopColor:'#e6d5ad')
      }
    }
    const glazing = ['#506975','#6c8a98','#839fa9','#415661','#a4b1b8']
    const bays=Math.max(2,Math.round(width/2.2)), bayWidth=(width-.70)/bays
    for(let bay=0;bay<bays;bay++) {
      const px=x+(bay+.5-bays/2)*bayWidth
      details.add(px,1.31,front(.12),bayWidth*.99,2.62,.34,style===3?'#3a424a':'#48403f')
      blueGlass.add(px,1.35,front(.308),bayWidth*.77,2.34,.06,bay===0?'#2f4b52':pick(glazing))
      details.add(px,1.69,front(.351),bayWidth*.74,.047,.065,'#b2a28b')
      details.add(px+bayWidth*.29,1.12,front(.372),.045,.29,.055,'#dac697')
      if (bay>0) details.add(px,2.32,front(.367),bayWidth*.65,.20,.041,'#dbba70')
    }
    if (sign===0 || sign===1) {
      const edgeColor=sign===0?'#673024':'#413952'
      for (const edge of [-1,1]) {
        structural.add(x+edge*(width/2-.64),5.98,front(.45),.95,6.0,.87,edgeColor)
        details.add(x+edge*(width/2-.64),6.2,front(.90),.50,4.93,.08,'#d8aa69')
      }
      for (let lantern=0;lantern<7;lantern++) {
        const px=x+width*(lantern/7-.423)
        round.add(px,2.75,front(1.29),.054,.25,.054,'#67523f')
        round.add(px,2.49,front(1.29),.48,.43,.48,lantern%2?'#d75833':'#eec77c')
        round.add(px,2.23,front(1.29),.25,.10,.25,'#62392c')
      }
    }
    if(style===3 || style===4) {
      for(const edge of [-1,1]) {
        const px=x+width*.43*edge
        structural.add(px,height*.59,front(.14),.53,height*.82,.51,style===3?'#617e8e':'#b5876f')
        details.add(px,height*.59,front(.43),.12,height*.82,.094,'#c2b5a4')
      }
    }
    if(style===5 || sign===8) {
      structural.add(x,height+1.18,front(-.75),width*.72,2.35,.60,shopColor)
      plaque(sign,x,height+1.18,front(-.44),width*.68,2.06,side)
    }
    for(let floor=style===5?7.6:6.5;floor<height-1;floor+=style===3?2.7:2.48) {
      for(let bay=0;bay<bays;bay++) {
        const px=x+(bay+.5-bays/2)*bayWidth
        details.add(px,floor,front(.10),bayWidth*.85,1.79,.20,trim)
        const glass=style===3?bayWidth*.81:bayWidth*.70
        blueGlass.add(px,floor+.038,front(.215),glass,1.53,.052,pick(glazing))
        details.add(px,floor+.66,front(.252),glass,.16,.044,style===3?'#8299a5':'#adc1c3')
        if(style===0 || style===4) {
          details.add(px,floor-.83,front(.34),bayWidth*.89,.14,.46,'#af9d85')
          details.add(px,floor+.10,front(.26),.056,1.42,.052,'#b4ab95')
        }
      }
      if(style===1 || style===4) details.add(x,floor-1.11,front(.20),width*.98,.14,.42,trim)
    }
    if(style===1 || style===4) {
      for(const edge of [-1,1]) {
        const px=x+edge*width*.40
        details.add(px,height*.62,front(.27),.20,height*.61,.24,'#77706a')
      }
    }
    if(style!==3 && Math.abs(x)<42) {
      const px=x+width*.38
      iron.add(px,6.85,front(.66),.12,.13,1.25,'#58565a')
      details.add(px,6.90,front(1.18),.24,2.42,1.08,shopColor)
      const vertical=new PlaneGeometry(.95,2.33)
      makeSignUV(vertical,...atlas.region(sign))
      // Blade signs are viewed along the street. Atlas letters are oriented from the sidewalk.
      vertical.rotateY(Math.PI*.5).translate(px+.127,6.90,front(1.18))
      plaques.push(vertical)
    }
  }

  for(const side of [-1,1] as const) {
    const main=[[-23,9.6,14,3,8],[-12.5,10.7,13,0,0],[0,13.8,22,3,3],[13.8,11.4,15,2,1],[24.3,8.6,17,4,4]]
    for (const [x,w,h,style,sign] of main) {
      shop(x,w,side<0?h:h+random()*6,11+random()*4,side,
        side<0?style:(style+2)%6,side<0?sign:(sign+5)%stores.length)
    }
    for(const direction of [-1,1]) {
      let near=29.15
      while(near<98) {
        const w=6+random()*6
        shop(direction*(near+w/2),w,9+random()*17,8+random()*8,side,Math.floor(random()*6),Math.floor(random()*(stores.length-1)))
        near+=w+.4+random()
      }
    }
    for(let row=0;row<2;row++) {
      for(let x=-108;x<106;x+=11+random()*6) {
        const z=side*(52+row*19+random()*3)
        const h=19+random()*27+row*5, w=7+random()*7
        far.add(x,h/2,z,w,h,9+random()*6,pick(walls))
        far.add(x,h+.9,z,w*.69,1.8,7.8,'#89989f')
        for(let level=8;level<h-2;level+=3.4) {
          far.add(x,level,z-side*6.85,w*.74,.72,.16,'#788b9a')
        }
      }
    }
  }

  // The vertical wheel is built into the frontage instead of occupying the plaza.
  const wheelSegments:BufferGeometry[]=[]
  const wheelX=-32.8, wheelY=15.35, wheelZ=-facadeFront+1.43
  const wheelGold='#deb250'
  for (const side of [-1,1]) {
    structural.add(wheelX+side*2.4,10.4,wheelZ-.4,.23,16.6,1.2,'#9d773d')
  }
  for(let section=0;section<48;section++) {
    const a=(section+.5)*Math.PI/24, x=wheelX+3.3*Math.cos(a), y=wheelY+8.4*Math.sin(a)
    const tangent=new Vector3(-3.3*Math.sin(a),8.4*Math.cos(a),0)
    for(const z of [wheelZ,wheelZ+.58]) {
      wheelSegments.push(unitBox.clone().scale(tangent.length()*Math.PI/24+.042,.19,.17)
        .rotateZ(Math.atan2(tangent.y,tangent.x)).translate(x,y,z))
    }
    if(section%6===1) {
      details.add(x,y-.29,wheelZ+.36,.85,.91,.79,section%12===1?'#ab4933':'#b78a3d')
      blueGlass.add(x,y-.20,wheelZ+.785,.65,.41,.08,'#4e677c')
    }
  }

  const wheel=new Mesh(mergeGeometries(wheelSegments),new MeshStandardMaterial({color:wheelGold,roughness:.58}))
  wheel.name='商業ビルの楕円観覧車'
  root.add(wheel)
  for(const segment of wheelSegments) segment.dispose()

  // An illuminated arcade canopy and curved corner marquee break up the shop row.
  for(const side of [-1,1]) {
    for(let slat=0;slat<13;slat++) {
      const t=(slat-6)/6, z=side*(facadeFront-1.65+1.22*t*t)
      structural.add(-22.8+t*3.95,4.56,z,.68,.64,1.44,'#694b73',side*(-.24*t))
      details.add(-22.8+t*3.95,4.33,z-side*.72,.68,.12,.085,'#e3b577',side*(-.24*t))
    }
    for (const x of [-8.3,8.3]) {
      details.add(x,.022,side*8.62,5.8,.036,.14,'#a78c6c')
      details.add(x,.028,side*8.33,5.8,.023,.077,'#8a7866')
    }
  }
  // Screen housings and mounted figures face the center from the north bank.
  for(const side of [-1,1]) {
    structural.add(0,8.7,side*(facadeFront-.36),12.9,6.31,.88,'#333e48')
    for(const edge of [-1,1]) {
      details.add(edge*6.355,8.7,side*(facadeFront-.85),.07,6.15,.06,'#b6baa9')
      details.add(0,8.7+edge*3.105,side*(facadeFront-.86),12.8,.052,.05,'#a8ab9a')
    }
  }
  const updateAds=electronicAds(root,0,8.7,-facadeFront+.90,12.5,5.87,-1,portable)
  const updateSouth=electronicAds(root,0,8.7,facadeFront-.9,12.5,5.87,1,portable)
  const moveSigns=buildSculptureSigns(root,facadeFront-1.08,portable)

  if(plaques.length) {
    const painted=new Mesh(mergeGeometries(plaques),atlas.material)
    painted.name='商店街の看板'
    root.add(painted)
    for(const geometry of plaques) geometry.dispose()
  }
  structural.finish(root,'商業施設・橋桁・護岸',portable)
  details.finish(root,'タイル・軒先・店舗の入口',portable)
  blueGlass.finish(root,'窓ガラス',portable)
  iron.finish(root,'橋の欄干と金物',portable)
  round.finish(root,'街灯と鉢植え',portable)
  far.finish(root,'遠景のビル群',portable)
  const water=buildCanal(root,facades,bridgeHalf,waterHalfWidth,facadeFront,sun,portable)
  if(portable) {
    root.userData.arena = { widthMeters:arenaRadius*2, depthMeters:arenaRadius*2, groundY:0 }
    makeWholeSceneClip(root)
  } else buildDaySky(root,sun)
  let time=0
  updateAds(0)
  updateSouth(8)
  return (dt:number)=>{
    time+=dt
    water.value=time
    updateAds(time)
    updateSouth(time+8)
    moveSigns(time)
  }
}
