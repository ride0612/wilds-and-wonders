// A continuous field on bind space, shared by all LODs and deformations.
// The original warp / weft pair recovers the point even on side-facing folds.
float2 a = WarpUV.xy;
float2 b = WeftUV.xy;
float x = (a.x - .47*b.x) / 1.2209;
float z = b.x + .47*x;
float y = .5 * ((a.y - .22*z) + (b.y - .22*x));
float3 dye = Pigment.rgb;
float coverage = 1;
float loom = .12;
float fine = 0;
float middle = 0;
float pattern = 0;
float2 d = float2(x + .41*z, -y + .085*z - .025*x);
float2 flow = float2(d.x+.0058*sin(19*y+3*z), d.y+.005*sin(35*x + 6*y));
#if PIXELSHADER
    float3 at = float3(x,y,z);
    coverage = max(length(ddx(at)),length(ddy(at)));
    fine = 1.0 - smoothstep(.002,.007,coverage);
    middle = 1.0 - smoothstep(.005,.021,coverage);
    pattern = 1.0 - smoothstep(.007,.025,coverage);
    float2 silkUV = flow * float2(1.31,1.28) + float2(.375,.681);
    // Sample the same motif for colour, highlights and micro-roughness.
    loom = Texture2DSample(Brocade,BrocadeSampler,silkUV).g;
#endif
float skin = 1.0-smoothstep(.08,.45,Layer);
float hair = smoothstep(.61,.93,Layer);
float cloth = (1.0-skin) * (1.0-hair);
float metal = smoothstep(.052,.42,Surface.x)*cloth;
float leather = smoothstep(.05,.20,Surface.x)*(1.0-metal)*cloth;
float textile = cloth*(1.0-smoothstep(.042,.175,Surface.x));
float chroma = max(max(dye.r,dye.g),dye.b)-min(min(dye.r,dye.g),dye.b);
float val = dot(dye,float3(.28,.6,.12));
float satin = textile * smoothstep(.008,.045,chroma)*(1.0-smoothstep(.36,.8,val));
float3 N = normalize(Nws);
float3 V = normalize(EyeVector);
float edge = 1.0-saturate(abs(dot(N,V)));
float rim = edge*edge;
float side = saturate(dot(N, float3(-.39,-.38,.837))*.5+.5);
float2 fibre = sin(6.2831853 * flow * float2(81.0,92.0));
float weave = (fibre.x*.46 + fibre.y*.37 + fibre.x*fibre.y*.47) * fine;
float shimmer = (sin((a.y+b.x*.21)*347.0+.66*sin(b.x*106.0)) * .60
               + cos((b.y-a.x*.44)*227.3) * .40) * fine;
float embossed = (loom - .112)*pattern;
float embroidery = max(embossed,0)*satin;
float chased = (.53*cos(164*a.y+18*b.x)+.47*sin(77*b.x-42*a.y))*middle;
float3 shade = dye;
float rough = Surface.y;
// Silk thread glints are warmer than the surrounding cloth. Within battle
// shading distances the pattern converges to the weight of the solid dye.
shade *= 1.0 + .094*weave*textile + .62*embossed*satin + .15*rim*satin;
shade += float3(.19,.136,.066)*embroidery*(.69+.7*side);
shade += (.0017*fine*textile*fibre.x + .003*rim*textile)*float3(1,.80,.49);
rough += (.038*weave-.055)*textile - .31*embroidery;
shade *= 1 + (.098*shimmer+.12*chased+.39*embossed)*metal + .10*shimmer*leather;
shade += max(.0,chased)*metal*float3(.032,.020,.008);
shade += metal*(.032+.07*side)*float3(1.0,.85,.62)*rim;
rough += (-.048-.059*chased-.14*embossed)*metal-.082*leather;
// Swept, fine streaks and broad bands make the individual hair clumps read
// even while the character turns. These masks never touch the eye whites.
float knot = (x-.67*z)+.012*sin(29*y-9*x)+.007*sin(37*z+18*y);
float strand = (.46*sin(971*knot+1.24*sin(36*y))+.34*sin(534*knot)+.20*cos(267*knot))*fine;
float comb = .55*sin(165*knot)+.45*sin(295*knot+z*11);
float band = saturate(1.0-abs(side-.72+.042*comb)*6);
band = band*band*(.28+.33*saturate(comb)+.39*saturate(strand))*(.25+.75*middle);
shade *= 1.0+hair*(strand*.48+comb*.15*middle+.05);
shade += float3(.06,.068,.092)*hair*band;
shade += float3(.009,.014,.021)*hair*rim;
rough = lerp(rough,.51-.17*band+.032*strand,hair);
// Warm, diffuse bounce on cheeks and fingers. A small shadow ramp supports
// the larger sculpted nose and eye planes when a brim obscures the key.
float warmth = .64 + .36*smoothstep(.3,.65,side);
float3 complexion = dye * (1.08+warmth*.17) * lerp(float3(1.10,.92,.91),float3(1.,1.01,1.),warmth);
complexion += float3(.032,.014,.009)*rim + dye*.015*shimmer;
shade = lerp(shade,complexion,skin);
rough = lerp(rough,.62+.05*rim,skin);
return float4(max(shade,float3(.0001,.0001,.0001)),clamp(rough,.215,.9));
