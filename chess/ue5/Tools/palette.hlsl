// Per-vertex skinning in the same basis as CastMotion::Skin.
// Row k represents a joint. Columns 0..2 hold affine rows and columns
// 3..5 are the corresponding inverse-transpose normal transforms.
// Each pair of joints fits exactly in an FP16 integer. Only secondary
// influences are stored, so single-joint vertices never lose precision.
uint2 pairKey = (uint2)round(Links.xy);
uint4 idx = uint4(pairKey.x / 40, pairKey.x % 40, pairKey.y / 40, pairKey.y % 40);
float3 secondary = float3(Weights.xy, Coat.y);
float4 w = float4(1.0 - secondary.x - secondary.y - secondary.z, secondary);
float4 local = float4(Vector.y,Vector.z,-Vector.x, IS_POINT);
float3 r = 0;
[unroll] for (int j=0;j<4;j++)
{
    [branch] if (w[j] > 0)
    {
        float4 a = Joints.Load(int3(BASE_COLUMN + 0, idx[j], 0));
        float4 b = Joints.Load(int3(BASE_COLUMN + 1, idx[j], 0));
        float4 c = Joints.Load(int3(BASE_COLUMN + 2, idx[j], 0));
        r += w[j] * float3(dot(a,local),dot(b,local),dot(c,local));
    }
}
float3 board = float3(-r.z,r.x,r.y);
return IS_POINT ? board - Vector.xyz : normalize(board);
