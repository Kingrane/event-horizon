import * as T from 'three'
import {TESSERACT_SCALE} from './tesseract4d.ts'

// The longitudinal coordinate is recorded time. The two sides of the
// passage share the same history but expose opposite sides of its folds.
export function makeTimeFold(history:T.DataTexture,archive:T.Texture){
  const material=new T.ShaderMaterial({
    uniforms:{historyMap:{value:history},archive:{value:archive},slice:{value:0},scaleCell:{value:TESSERACT_SCALE}},
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      uniform sampler2D historyMap;
      uniform float slice, scaleCell;
      varying vec3 sheet;
      varying float fuel;
      void main(){
        float t=uv.x, h=uv.y*2.-1., side=position.z;
        int idx=int(t*float(textureSize(historyMap,0).x-1)+.5);
        vec4 state=texelFetch(historyMap,ivec2(idx,0),0);
        vec4 attitude=texelFetch(historyMap,ivec2(idx,1),0);
        float offset=2.*t-1.-slice;
        float crease=exp(-offset*offset*11.);
        float roll=.28*attitude.w+.24*attitude.x+side*.13;
        float spread=.59+side*state.x*.13+.11*state.z-.18*crease;
        vec3 p=vec3(.5+side*(spread+.08*h*h)+h*roll,
          .5+.17*state.y+h*(.62+.09*crease),.23+2.01*t+.08*state.z);
        sheet=vec3(offset,h,t);
        fuel=state.w;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p/scaleCell,1.);
      }`,
    fragmentShader:`
      uniform sampler2D archive;
      varying vec3 sheet;
      varying float fuel;
      void main(){
        float d=sheet.x,h=sheet.y;
        float edge=smoothstep(.0,.12,min(sheet.z,1.-sheet.z))*(1.-smoothstep(.65,1.,abs(h)));
        float focus=exp(-d*d*5.8);
        float rib=h*112.;
        float line=1.-smoothstep(.02,.18,abs(fract(rib)-.5));
        line=mix(line,.1,smoothstep(.25,1.,fwidth(rib)));
        vec2 st=vec2(.5-d*.64,h*.72+.5);
        st.x+=.006*sin(floor(rib)*4.3);
        vec3 past=texture2D(archive,clamp(st,.002,.998)).rgb;
        past=past/(1.+past*.55);
        vec3 metal=mix(vec3(.12,.165,.20),vec3(.66,.44,.2),smoothstep(.0,.9,fuel));
        vec3 col=metal*(.18+line*.82)+focus*past*1.35;
        col+=vec3(1.,.79,.46)*(.65+.4*fuel)*exp(-abs(d)*86.);
        gl_FragColor=vec4(col,edge*(.13+.59*focus+.1*line));
      }`
  })
  material.forceSinglePass=true
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  for(const side of [-1,1]){
    const geometry=new T.PlaneGeometry(1,1,history.image.width-1,8)
    geometry.translate(0,0,side)
    const sheet=new T.Mesh(geometry,material)
    sheet.frustumCulled=false
    scene.add(sheet)
  }
  return {
    draw(gpu:T.WebGLRenderer,cam:T.PerspectiveCamera,eye:T.Vector3,w:number){
      material.uniforms.slice.value=w
      camera.projectionMatrix.copy(cam.projectionMatrix)
      camera.quaternion.copy(cam.quaternion)
      camera.position.copy(eye)
      gpu.render(scene,camera)
    },
    dispose(){
      for(const sheet of scene.children)(sheet as T.Mesh).geometry.dispose()
      material.dispose()
    }
  }
}
