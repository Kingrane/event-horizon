// Near-field material for Opal (surface kind 8). Owned by the Opal flight profile.
vec4 shadePrism(SurfaceIn s){
  vec3 local=s.local; vec3 relative=s.relative; vec3 n=s.n; vec3 lightDir=s.lightDir;
  float salt=s.salt; float grit=s.grit; float shadow=s.shadow; float haze=s.haze; float d=s.d;

  float px=length(fwidth(local));
  float nearW=1.-smoothstep(.12,.85,px);
  float midW=1.-smoothstep(.55,4.0,px);
  float veinW=1.-smoothstep(3.5,12.,px);

  // Steep terrace risers are glassy flow faces; treads carry dusty ash.
  float riser=smoothstep(.015,.11,1.-n.y);
  float glass=noise3(local*vec3(.075,.11,.075)+salt*.7);
  float flow=noise3(vec3(local.x*.045,local.y*.38,local.z*.045)+salt*.35);
  float facetFine=noise3(local*vec3(.29,.22,.29)+salt*.5);
  float facetMid=noise3(local*vec3(.07,.11,.07)+salt*.55);
  float facets=mix(facetMid,facetFine,nearW);
  facets=mix(.5,facets,.25+.75*midW);

  vec3 obsidian=mix(vec3(.007,.010,.017),vec3(.030,.040,.054),clamp(salt*.45+glass*.30+.12*facets,0.,1.));
  float band=.5+.5*sin(local.y*.22+salt*3.1);
  obsidian*=(.62+.55*flow)*(.54+.54*(1.-riser))*(.80+.32*band);
  obsidian=mix(obsidian,obsidian*vec3(.78,1.08,1.06),band*.22);
  float ash=smoothstep(.52,.84,salt*.7+glass*.4)*(1.-riser);
  obsidian=mix(obsidian,vec3(.050,.056,.062),ash*.52);

  // Sparse, long mineral seams: emerald-turquoise with rarer copper-gold.
  float zone=noise3(local*vec3(.0027,.0065,.0027)+vec3(3.1,7.7,1.3));
  float rare=smoothstep(.62,.76,zone+(salt-.5)*.35);
  float warm=smoothstep(.60,.76,noise3(local*vec3(.0042,.011,.0042)+vec3(9.4,2.1,5.2)));
  // Rare verdigris and copper staining on flat treads.
  float verd=smoothstep(.60,.78,zone*.6+glass*.4)*(1.-riser);
  obsidian=mix(obsidian,vec3(.030,.17,.13),verd*.42);
  obsidian=mix(obsidian,vec3(.24,.12,.045),warm*smoothstep(.50,.75,zone)*.30*(1.-riser));
  float vn=abs(noise3(local*vec3(.0018,.0048,.0018)+vec3(1.7,4.3,8.6))-.52);
  float lw=max(.0022,fwidth(vn)*1.8);
  float veinAmt=.38+.62*rare;
  float line=(1.-smoothstep(0.,lw,vn))*.7+(1.-smoothstep(0.,lw*2.5,vn))*.3;
  float core=line*veinAmt*veinW;
  vec3 cool=mix(vec3(.02,.50,.34),vec3(.028,.40,.44),smoothstep(.3,.8,glass));
  vec3 warmCol=mix(vec3(.60,.25,.055),vec3(.88,.58,.16),smoothstep(.3,.8,flow));
  vec3 seam=mix(cool,warmCol,warm);

  vec3 base=mix(obsidian,seam*.30,clamp(core*1.25,0.,.85));
  // Crystalline facets catch the pulsar on broken risers and outcrops.
  float crystal=smoothstep(.60,.80,facets)*midW;
  base=mix(base,mix(vec3(.02,.10,.09),vec3(.18,.10,.03),warm)*.50,crystal*(.08+.10*rare));

  // Approximate view vector in the basin frame (camera rides near the ship).
  vec3 view=normalize(vec3(-relative.x,max(1.,-relative.y),-relative.z));
  vec3 bump=vec3(glass-.5,0.,flow-.5)*.10*midW+vec3(facets-.5,0.,salt-.5)*.18*nearW;
  vec3 nn=normalize(n+bump);
  float facing=max(0.,dot(nn,lightDir));
  vec3 ambient=vec3(.024,.036,.054);
  vec3 sunCol=vec3(.74,.92,1.14);
  vec3 col=base*(.72+.46*grit)*(ambient+sunCol*facing*shadow);

  // Pulsar cadence as on the orbital shader and ship light.
  float beat=.5+.5*sin(time*6.-local.y*.012+salt*2.1);
  float pulse=.58+.42*beat*sqrt(beat);
  float day=smoothstep(-.16,.19,lightDir.y);
  float litSide=smoothstep(.0,.25,facing);

  // Glassy highlights on obsidian facets.
  vec3 refl=reflect(-lightDir,nn);
  float sheen=pow(max(0.,dot(refl,view)),14.)*(.22+.45*flow)*midW;
  col+=vec3(.22,.46,.60)*sheen*.08*shadow*litSide;
  float spec=pow(max(0.,dot(normalize(lightDir+view),nn)),80.);
  vec3 sparkle=mix(vec3(.48,.80,.90),vec3(.88,.66,.32),warm);
  col+=sparkle*spec*crystal*shadow*(.045+.065*pulse)*litSide;
  col+=sparkle*riser*smoothstep(.55,.85,flow)*shadow*(.018+.028*pulse)*litSide;

  // Seam glow and faint glass sheen survive the night tint inside terrainColor().
  vec3 glow=seam*(core*(.36+.10*core))*pulse+sparkle*crystal*core*.08*pulse;
  glow+=mix(vec3(.02,.18,.15),vec3(.18,.10,.035),warm)*crystal*.12*pulse;
  vec3 nightGlass=vec3(.015,.025,.035)*(.35+.65*flow)*(.45+.55*riser)*(1.-day);
  vec3 tint=mix(vec3(.047,.094,.21),vec3(1.),day);
  col+=(glow+nightGlass)/max(tint,vec3(.03));

  col=mix(col,vec3(.020,.052,.060),haze*.30);
  return terrainColor(col,d);
}
