import * as T from 'three'
import type { Lens } from './lens.ts'

// Project finite geometry back along the primary branch of the same fan of
// geodesics that bends the sky. Solve u(phi, q) = 1/r in table coordinates.
export const geodesicScale={value:1}
const projection=`
uniform sampler2D geodesics;
uniform float edgeQ,geodesicScale;
varying float pathDepth;
float residual(int column,int row,float f,float phi,float invR){
  float stop=texelFetch(geodesics,ivec2(column,129),0).r;
  if(abs(stop)<=phi)return stop<0.?1.:-invR;
  return mix(texelFetch(geodesics,ivec2(column,row),0).r,
             texelFetch(geodesics,ivec2(column,row+1),0).r,f)-invR;
}
vec4 projectRay(vec3 p,vec3 delta){
  float scale=geodesicScale;
  vec3 cam=cameraPosition/scale;
  vec3 ps=p/scale;
  float r=length(ps);
  vec3 axis=normalize(cam), to=delta/scale;
  float range=length(to);
  vec3 transverse=to-axis*dot(to,axis);
  float span=length(transverse);
  float phi=atan(span,dot(ps,axis));
  pathDepth=phi+range*.0001;
  vec3 ray=to/max(range,1.e-7);
  float q=atan(span,-dot(to,axis));
  float row=phi*15.27887454;
  if(phi>.001 && span>1.e-6){
    int lo=0,hi=1535;
    for(int k=0;k<11;k++){
      int mid=(lo+hi)/2;
      if(residual(mid,int(row),fract(row),phi,1./r)>0.)lo=mid;
      else hi=mid;
    }
    float a=residual(lo,int(row),fract(row),phi,1./r);
    float b=residual(hi,int(row),fract(row),phi,1./r);
    float x=float(lo)+.5+clamp(a/max(a-b,1.e-9),0.,1.);
    float t=(x-384.)/(x<384.?384.:1152.);
    float angle=x<384.?edgeQ*(1.-t*t):edgeQ*exp(log(3.14159265/edgeQ)*t*t);
    q=mix(q,angle,smoothstep(.001,.012,phi));
    ray=transverse/span*sin(q)-axis*cos(q);
  }
  float rEye=length(cam);
  float aberration=1.+.53*(1.-smoothstep(2.4,6.8,rEye))+2.6*(1.-smoothstep(1.04,3.05,rEye));
  if(span>1.e-6&&aberration>1.){
    q=2.*atan(sin(q*.5),aberration*cos(q*.5));
    ray=transverse/span*sin(q)-axis*cos(q);
  }
  return projectionMatrix*vec4(mat3(viewMatrix)*(ray*range*scale),1.);
}
vec4 projectBody(vec3 p){
  return projectRay(p,p-cameraPosition);
}
vec4 projectPlanet(vec3 local){
  // Three builds the model-view translation on the CPU in double precision.
  // Subtracting two galactic positions in GLSL would jitter by kilometres.
  vec3 delta=transpose(mat3(viewMatrix))*(modelViewMatrix*vec4(local,1.)).xyz;
  return projectRay(cameraPosition+delta,delta);
}`

export function bendGeometry(root:T.Group,lens:Lens){
  const edge={value:lens.angle}
  const seen=new Set<T.Material>()
  root.traverse(obj=>{
    if(!(obj instanceof T.Mesh||obj instanceof T.Line))return
    const mat=obj.material as T.Material
    if(seen.has(mat))return
    seen.add(mat)
    mat.onBeforeCompile=shader=>{
      shader.uniforms.geodesics={value:lens.map}
      shader.uniforms.edgeQ=edge
      shader.uniforms.geodesicScale=geodesicScale
      let code=shader.vertexShader
      if(code.includes('#include <project_vertex>')){
        code=code.replace('#include <project_vertex>',`
          #include <project_vertex>
          vec4 bodyPos=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            bodyPos=instanceMatrix*bodyPos;
          #endif
          gl_Position=projectBody((modelMatrix*bodyPos).xyz);
        `)
      }else{
        code=code.replace('gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);','gl_Position=projectBody((modelMatrix*vec4(position,1.)).xyz);')
          .replace('gl_Position=projectionMatrix*modelViewMatrix*vec4(localP,1.);','gl_Position=projectPlanet(localP);')
          .replace(/gl_Position\s*=\s*projectionMatrix\s*\*\s*viewMatrix\s*\*\s*wp;/,'gl_Position=projectBody(wp.xyz);')
          .replace('gl_Position=projectionMatrix*mv;', 'gl_Position=projectBody(modelMatrix[3].xyz+transpose(mat3(viewMatrix))*vec3(position.xy,0.));')
          .replace('gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);','gl_Position=projectBody(worldPos);')
      }
      shader.vertexShader=projection+'\n'+code
      shader.fragmentShader='varying float pathDepth;\n'+shader.fragmentShader.replace(/void main\s*\(\s*\)\s*\{/, 'void main(){gl_FragDepth=min(.99999,pathDepth*.25);')
    }
    mat.customProgramCacheKey=()=> 'finite-geodesic-v2'
  })
  return edge
}
