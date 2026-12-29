// 천 물리 엔진 (C -> WebAssembly). 외부 라이브러리 없음.
//  1) 잘게 나눠 풀기(small steps) XPBD: 한 장면을 S번으로 나누고 제약을 한 번씩 푼다. 유연함 a~ = 1/(k h^2)
//  2) 몸 충돌: 움직이는 몸 표면(삼각형)에서 가장 가까운 점을 찾아 밖으로 밀고, 쿨롱 마찰을 준다
//     가까운 점은 지난 장면의 답에서 이웃을 따라 걸어가 찾는다(시간 연속성). 일부는 매번 격자로 새로 찾는다
//  3) 자기 충돌: 공간 해시로 가까운 점 쌍을 찾아 두께만큼 떨어뜨린다
//  4) 공기: 면마다 바람을 받는 힘(수직 성분)
// 단위는 m, kg, s
typedef float f32; typedef int i32; typedef unsigned u32;
#ifdef __wasm__
extern unsigned char __heap_base; static u32 top_; 
#define EXPORT(n) __attribute__((export_name(#n)))
static inline f32 sq(f32 x){return __builtin_sqrtf(x);}
static inline f32 fl(f32 x){return __builtin_floorf(x);}
void *memset(void *d,int c,__SIZE_TYPE__ n){unsigned char*p=d;while(n--)*p++=(unsigned char)c;return d;}
void *memcpy(void *d,const void *s,__SIZE_TYPE__ n){unsigned char*p=d;const unsigned char*q=s;while(n--)*p++=*q++;return d;}
EXPORT(alloc) void* alloc(u32 n){if(!top_)top_=((u32)&__heap_base+15)&~15u;u32 p=top_;top_+=(n+15)&~15u;u32 need=(top_+65535)>>16,have=__builtin_wasm_memory_size(0);if(need>have)__builtin_wasm_memory_grow(0,need-have);return (void*)p;}
EXPORT(mark) u32 mark(void){alloc(0);return top_;}
EXPORT(rewind_) void rewind_(u32 p){top_=p;}
#else
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define EXPORT(n)
static inline f32 sq(f32 x){return sqrtf(x);} static inline f32 fl(f32 x){return floorf(x);}
void* alloc(u32 n){return calloc(1,n+16);}
#endif
#define MIN(a,b) ((a)<(b)?(a):(b))
#define MAX(a,b) ((a)>(b)?(a):(b))

// ---------- 몸 ----------
typedef struct{ i32 n,nt; f32 *rest,*w,*off; unsigned short *bi; i32 *tri; f32 *p,*p0,*nr,*n0; i32 *ns,*nb; i32 *ts,*tl; i32 *head,*next; unsigned char*lab; } Body;
static Body B; static i32 fresh=1;
#define HB 16384
static inline u32 hash3(i32 x,i32 y,i32 z){return ((u32)x*73856093u ^ (u32)y*19349663u ^ (u32)z*83492791u)&(HB-1);}
// off[i]<0 이면 충돌에서 뺀다(손가락처럼 가는 곳). 바지를 입은 만큼 더 띄우는 거리는 cloth_off 로 따로 준다
EXPORT(body_init) void body_init(i32 n,i32 nt,f32*rest,unsigned short*bi,f32*w,i32*tri,f32*off){
  B.n=n;B.nt=nt;B.rest=rest;B.bi=bi;B.w=w;B.tri=tri;B.off=off;B.p=alloc(12*n);B.p0=alloc(12*n);B.nr=alloc(12*n);B.n0=alloc(12*n);B.ts=alloc(4*(n+1));B.tl=alloc(12*nt);B.ns=alloc(4*(n+1));B.nb=alloc(24*nt);B.head=alloc(4*HB);B.next=alloc(4*n);
  memset(B.ts,0,4*(n+1));for(i32 i=0;i<3*nt;i++)B.ts[tri[i]+1]++;for(i32 i=0;i<n;i++)B.ts[i+1]+=B.ts[i];i32*c=alloc(4*n);memcpy(c,B.ts,4*n);for(i32 t=0;t<nt;t++)for(i32 k=0;k<3;k++)B.tl[c[tri[3*t+k]]++]=t;
  i32 m=0;for(i32 i=0;i<n;i++){B.ns[i]=m;for(i32 a=B.ts[i];a<B.ts[i+1];a++)for(i32 k=0;k<3;k++){i32 j=tri[3*B.tl[a]+k];if(j==i)continue;i32 dup=0;for(i32 q=B.ns[i];q<m;q++)if(B.nb[q]==j){dup=1;break;}if(!dup)B.nb[m++]=j;}}B.ns[n]=m;fresh=1;}
// 몸의 부위 이름표(1 몸통, 2 왼팔, 4 오른팔). 소매는 그 팔하고만, 몸판은 몸통하고만 부딪힌다: 팔이 몸에 겹쳐도 옷이 말려 들지 않는다
EXPORT(body_label) void body_label(unsigned char*l){B.lab=l;}
EXPORT(body_p) f32* body_p(void){return B.p;}
// 뼈 행렬(열 우선 4x4)로 몸 표면을 움직인다
EXPORT(body_pose) void body_pose(const f32*M){memcpy(B.p0,B.p,12*B.n);memcpy(B.n0,B.nr,12*B.n);
  for(i32 i=0;i<B.n;i++){f32 x=B.rest[3*i],y=B.rest[3*i+1],z=B.rest[3*i+2],X=0,Y=0,Z=0;for(i32 k=0;k<4;k++){f32 w=B.w[4*i+k];if(w==0)continue;const f32*m=M+16*B.bi[4*i+k];X+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);Y+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);Z+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);}B.p[3*i]=X;B.p[3*i+1]=Y;B.p[3*i+2]=Z;}
  memset(B.nr,0,12*B.n);for(i32 t=0;t<B.nt;t++){i32 a=3*B.tri[3*t],b=3*B.tri[3*t+1],c=3*B.tri[3*t+2];f32*p=B.p;f32 ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;i32 q[3]={a,b,c};for(i32 k=0;k<3;k++){B.nr[q[k]]+=nx;B.nr[q[k]+1]+=ny;B.nr[q[k]+2]+=nz;}}
  for(i32 i=0;i<B.n;i++){f32*n=B.nr+3*i,l=1.f/(sq(n[0]*n[0]+n[1]*n[1]+n[2]*n[2])+1e-20f);n[0]*=l;n[1]*=l;n[2]*=l;}
  if(fresh){memcpy(B.p0,B.p,12*B.n);memcpy(B.n0,B.nr,12*B.n);fresh=0;}
  /* 충돌은 움직이기 전 표면에서 찾아 그 면을 따라간다(연속 충돌). 빠른 팔이 소매를 뚫고 나가지 않는다 */
  const f32 c=1.f/.04f;for(i32 i=0;i<HB;i++)B.head[i]=-1;for(i32 i=0;i<B.n;i++){if(B.off[i]<0)continue;u32 h=hash3((i32)fl(B.p0[3*i]*c),(i32)fl(B.p0[3*i+1]*c),(i32)fl(B.p0[3*i+2]*c));B.next[i]=B.head[h];B.head[h]=i;}}
static inline f32 d2v(const f32*x,i32 i){f32 a=x[0]-B.p0[3*i],b=x[1]-B.p0[3*i+1],c=x[2]-B.p0[3*i+2];return a*a+b*b+c*c;}
static i32 search(const f32*x,i32 m){const f32 c=1.f/.04f;i32 a=(i32)fl(x[0]*c),b=(i32)fl(x[1]*c),e=(i32)fl(x[2]*c),best=-1;f32 bd=.04f*.04f*2.2f;for(i32 i=-1;i<2;i++)for(i32 j=-1;j<2;j++)for(i32 k=-1;k<2;k++)for(i32 q=B.head[hash3(a+i,b+j,e+k)];q>=0;q=B.next[q]){if(m&&!(B.lab[q]&m))continue;f32 d=d2v(x,q);if(d<bd){bd=d;best=q;}}return best;}
static i32 walk(const f32*x,i32 i,i32 m){f32 d=d2v(x,i);for(i32 s=0;s<24;s++){i32 g=i;for(i32 q=B.ns[i];q<B.ns[i+1];q++){if(m&&!(B.lab[B.nb[q]]&m))continue;f32 e=d2v(x,B.nb[q]);if(e<d){d=e;g=B.nb[q];}}if(g==i)break;i=g;}return i;}
// 점에서 삼각형까지 가장 가까운 곳의 무게중심 좌표 (Ericson, Real-Time Collision Detection 5.1.5)
static void closest(const f32*p,const f32*a,const f32*b,const f32*c,f32*o){f32 ab[3],ac[3],ap[3];for(i32 k=0;k<3;k++){ab[k]=b[k]-a[k];ac[k]=c[k]-a[k];ap[k]=p[k]-a[k];}
  #define DOT(u,v) (u[0]*v[0]+u[1]*v[1]+u[2]*v[2])
  f32 d1=DOT(ab,ap),d2=DOT(ac,ap);if(d1<=0&&d2<=0){o[0]=1;o[1]=o[2]=0;return;}f32 bp[3]={p[0]-b[0],p[1]-b[1],p[2]-b[2]},d3=DOT(ab,bp),d4=DOT(ac,bp);if(d3>=0&&d4<=d3){o[1]=1;o[0]=o[2]=0;return;}
  f32 vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0){f32 v=d1/(d1-d3);o[0]=1-v;o[1]=v;o[2]=0;return;}f32 cp[3]={p[0]-c[0],p[1]-c[1],p[2]-c[2]},d5=DOT(ab,cp),d6=DOT(ac,cp);if(d6>=0&&d5<=d6){o[2]=1;o[0]=o[1]=0;return;}
  f32 vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0){f32 w=d2/(d2-d6);o[0]=1-w;o[1]=0;o[2]=w;return;}f32 va=d3*d6-d5*d4;if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){f32 w=(d4-d3)/((d4-d3)+(d5-d6));o[0]=0;o[1]=1-w;o[2]=w;return;}
  f32 dn=1.f/(va+vb+vc);o[1]=vb*dn;o[2]=vc*dn;o[0]=1-o[1]-o[2];}

// ---------- 천 ----------
typedef struct{ i32 n,ne,nh,nt; f32 *x,*v,*q,*w; i32 *e; f32 *l; i32 *h; f32 *hk,*lam; i32 *t; i32 *near; f32 *cp,*cn,*ce,*cv,*cg; unsigned char *hit; i32 *hd,*nx; i32 *pr; f32*pin,*off,*leash; unsigned char*mask; i32 np; f32*pf,*es,*mk; unsigned char*hand; i32 grip; i32 turn,sweeps; f32 ks,kc,kb,mu,th,drag,damp,self,lim,idt; f32 wind[3]; unsigned char*loose; i32 eco; f32*side,*wall; } Cloth;
static Cloth C[4];
EXPORT(cloth_init) void cloth_init(i32 id,i32 n,i32 ne,i32 nh,i32 nt,f32*x,f32*w,i32*e,f32*l,i32*h,i32*t,f32*pin,const f32*rp){Cloth*c=C+id;c->n=n;c->ne=ne;c->nh=nh;c->nt=nt;c->x=x;c->w=w;c->e=e;c->l=l;c->h=h;c->t=t;c->hk=alloc(24*nh);c->lam=alloc(4*ne);c->pin=pin;c->v=alloc(12*n);c->q=alloc(12*n);c->near=alloc(4*n);c->cp=alloc(12*n);c->cn=alloc(12*n);c->ce=alloc(12*n);c->cv=alloc(12*n);c->cg=alloc(4*n);c->hit=alloc(n);c->hd=alloc(4*HB);c->nx=alloc(4*n);c->pr=alloc(8*40000);c->turn=0;c->pf=alloc(4*n);memset(c->pf,0,4*n);memset(c->lam,0,4*ne);memset(c->v,0,12*n);for(i32 i=0;i<n;i++)c->near[i]=-1;
  // 굽힘: 두 삼각형이 만나는 모서리마다 이차식(Bergou 2006). s = K0 x0 + K1 x1 + K2 x2 + K3 x3, 에너지 = 3B/(2(A0+A1)) |s - 원래 굽은 양|^2
  for(i32 i=0;i<nh;i++){const f32*X[4];for(i32 k=0;k<4;k++)X[k]=rp+3*h[4*i+k];f32 e0[3],e1[3],e2[3],e3[3],e4[3];for(i32 k=0;k<3;k++){e0[k]=X[1][k]-X[0][k];e1[k]=X[2][k]-X[0][k];e2[k]=X[3][k]-X[0][k];e3[k]=X[2][k]-X[1][k];e4[k]=X[3][k]-X[1][k];}
    f32 c1[3]={e0[1]*e1[2]-e0[2]*e1[1],e0[2]*e1[0]-e0[0]*e1[2],e0[0]*e1[1]-e0[1]*e1[0]},c2[3]={e2[1]*e0[2]-e2[2]*e0[1],e2[2]*e0[0]-e2[0]*e0[2],e2[0]*e0[1]-e2[1]*e0[0]};f32 A=sq(DOT(c1,c1))+1e-9f,E=sq(DOT(c2,c2))+1e-9f;f32 c01=DOT(e0,e1)/A,c02=DOT(e0,e2)/E,c03=-DOT(e0,e3)/A,c04=-DOT(e0,e4)/E;f32*K=c->hk+6*i;K[0]=c03+c04;K[1]=c01+c02;K[2]=-c01-c03;K[3]=-c02-c04;K[4]=3.f/(.5f*(A+E));
    f32 n[3],sv[3];for(i32 k=0;k<3;k++){n[k]=c1[k]+c2[k];sv[k]=K[0]*X[0][k]+K[1]*X[1][k]+K[2]*X[2][k]+K[3]*X[3][k];}f32 l_=1.f/(sq(DOT(n,n))+1e-12f);K[5]=(sv[0]*n[0]+sv[1]*n[1]+sv[2]*n[2])*l_;}}
EXPORT(cloth_set) void cloth_set(i32 id,f32 ks,f32 kc,f32 kb,f32 mu,f32 th,f32 drag,f32 damp,f32 self,f32 lim){Cloth*c=C+id;c->ks=ks;c->kc=kc;c->kb=kb;c->mu=mu;c->th=th;c->drag=drag;c->damp=damp;c->self=self;c->lim=lim;if(!c->sweeps)c->sweeps=2;}
EXPORT(cloth_sweeps) void cloth_sweeps(i32 id,i32 n){C[id].sweeps=n;}
EXPORT(cloth_off) void cloth_off(i32 id,f32*o){C[id].off=o;}
EXPORT(cloth_mask) void cloth_mask(i32 id,unsigned char*m,f32*l){C[id].mask=m;C[id].leash=l;}
// 두 다리의 천이 서로를 지나치지 않게 하는 벽. side: 점마다 왼다리 +, 오른다리 -, 크기는 벽의 세기(0~1, 가랑이 근처는 0)
// 벽은 두 다리의 뼈(엉덩이-무릎-발목)에서 같은 거리에 있는 면이다. 천끼리 짝을 찾지 않아 점마다 한 번만 재면 되고, 한 번 엇갈린 점도 제 다리 쪽으로 돌아온다
static f32 LEG[18];
EXPORT(cloth_side) void cloth_side(i32 id,f32*s){C[id].side=s;C[id].wall=alloc(16*C[id].n);}
EXPORT(cloth_legs) void cloth_legs(const f32*p){for(i32 i=0;i<18;i++)LEG[i]=p[i];}
static f32 bone_near(const f32*x,const f32*L,f32*o){f32 best=1e9f;for(i32 s=0;s<2;s++){const f32*a=L+3*s;f32 u[3],z[3];for(i32 k=0;k<3;k++){u[k]=a[3+k]-a[k];z[k]=x[k]-a[k];}f32 t=DOT(z,u)/(DOT(u,u)+1e-9f);t=t<0?0:t>1&&s==0?1:t;f32 d=0,p[3];for(i32 k=0;k<3;k++){p[k]=a[k]+u[k]*t;d+=(x[k]-p[k])*(x[k]-p[k]);}if(d<best){best=d;for(i32 k=0;k<3;k++)o[k]=p[k];}}return best;}
static void walls(Cloth*c){for(i32 i=0;i<c->n;i++){f32*W=c->wall+4*i,s=c->side[i],m=s<0?-s:s;W[3]=-1e9f;if(m<.01f)continue;f32 own[3],oth[3],n[3];const f32*x=c->x+3*i;bone_near(x,LEG+(s>0?0:9),own);bone_near(x,LEG+(s>0?9:0),oth);for(i32 k=0;k<3;k++)n[k]=own[k]-oth[k];f32 l=sq(DOT(n,n));if(l<.02f)continue;/* 다리가 겹쳐 방향을 알 수 없으면 세우지 않는다 */f32 h=0;for(i32 k=0;k<3;k++){n[k]/=l;W[k]=n[k];h+=.5f*(own[k]+oth[k])*n[k];}W[3]=h+.0035f*m-.03f*(1-m);}}
static inline void wall(const Cloth*c,i32 i,f32*p){const f32*W=c->wall+4*i;if(W[3]<-1e8f)return;f32 d=W[3]-DOT(p,W);if(d<=0)return;d=MIN(d,.004f);for(i32 k=0;k<3;k++)p[k]+=W[k]*d;}
EXPORT(cloth_wind) void cloth_wind(i32 id,f32 a,f32 b,f32 e){C[id].wind[0]=a;C[id].wind[1]=b;C[id].wind[2]=e;}
EXPORT(cloth_v) f32* cloth_v(i32 id){return C[id].v;}
EXPORT(cloth_hit) unsigned char* cloth_hit(i32 id){return C[id].hit;}
EXPORT(cloth_rest) void cloth_rest(i32 id){Cloth*c=C+id;memset(c->v,0,12*c->n);memset(c->lam,0,4*c->ne);for(i32 i=0;i<c->n;i++)c->near[i]=-1;}

EXPORT(cloth_forget) void cloth_forget(i32 id,i32 k){C[id].near[k]=-1;}
// 실마다 뻣뻣함 배율: 삼각형 크기가 달라도 천의 당기는 힘(N/m)이 같게 한다 (Van Gelder 1998: 이웃 넓이 / 길이^2)
// 팽팽한 천의 누르는 힘까지 마찰에 넣을지. 천천히 움직이는 힘 재기에서만 켠다: 화면에서는 빠른 팔에 소매가 붙들려 뚫린다(30번 중 11번)
EXPORT(cloth_mu) void cloth_mu(i32 id,f32*m){C[id].mk=m;}
// 손으로 집은 점의 표시(1=집음). 손을 따라가지만 몸 표면에서 멈춘다. 허리처럼 원래 묶인 점은 표시하지 않는다
EXPORT(cloth_hand) void cloth_hand(i32 id,unsigned char*h){C[id].hand=h;}
EXPORT(cloth_grip) void cloth_grip(i32 id,i32 on){C[id].grip=on;}
// 고무줄처럼 원래 늘어나는 변의 표시(1). 늘어남 제한(lim)을 받지 않는다
EXPORT(cloth_loose) void cloth_loose(i32 id,unsigned char*m){C[id].loose=m;}
// 화면용 빠른 풀이(1): 공기 저항은 한 장면에 한 번, 굽힘은 두 단계에 한 번 푼다. 압력을 잴 때는 켜지 않는다
EXPORT(cloth_eco) void cloth_eco(i32 id,i32 on){C[id].eco=on;}
EXPORT(cloth_edge) void cloth_edge(i32 id,f32*s){C[id].es=s;}
static void press(Cloth*c,f32 g,f32*y);
/* 빠른 풀이: 가까운 몸이 없던 점(4cm 밖)은 한 번 걸러 찾고, 표면에서 4.5cm 넘게 떨어진 점은 삼각형까지 따지지 않는다. 몸은 한 번에 2cm 까지만 움직인다 */
static void contacts(Cloth*c){if(!B.n){for(i32 i=0;i<c->n;i++)c->cg[i]=1e9f;return;}i32 tr=c->turn++&7;for(i32 i=0;i<c->n;i++){f32*x=c->x+3*i;i32 g=c->near[i];c->cg[i]=1e9f;if(g==-2&&c->eco&&(i+tr)&1)continue;if(g<0||(i&7)==tr){i32 s=search(x,c->mask?c->mask[i]:0);if(s>=0&&(g<0||d2v(x,s)<d2v(x,walk(x,g,c->mask?c->mask[i]:0))))g=s;}if(g<0){c->near[i]=-2;continue;}g=walk(x,g,c->mask?c->mask[i]:0);c->near[i]=g;f32 far=d2v(x,g);if(far>.0081f){c->near[i]=-2;continue;}if(c->eco&&far>.002025f)continue;
    f32 bd=1e9f,bo[3]={1,0,0};i32 bt=-1;for(i32 a=B.ts[g];a<B.ts[g+1];a++){i32*t=B.tri+3*B.tl[a];f32 o[3];const f32*A=B.p0+3*t[0],*E=B.p0+3*t[1],*F=B.p0+3*t[2];closest(x,A,E,F,o);f32 d=0;for(i32 k=0;k<3;k++){f32 z=x[k]-(o[0]*A[k]+o[1]*E[k]+o[2]*F[k]);d+=z*z;}if(d<bd){bd=d;bt=B.tl[a];bo[0]=o[0];bo[1]=o[1];bo[2]=o[2];}}
    if(bt<0)continue;i32*t=B.tri+3*bt;f32 off=0;f32 n[3]={0,0,0},e_[3]={0,0,0};for(i32 k=0;k<3;k++){f32 a=0,b=0;for(i32 j=0;j<3;j++){a+=bo[j]*B.p[3*t[j]+k];b+=bo[j]*B.p0[3*t[j]+k];n[k]+=bo[j]*B.n0[3*t[j]+k];e_[k]+=bo[j]*B.nr[3*t[j]+k];}c->cp[3*i+k]=a;c->cv[3*i+k]=a-b;}
    if(c->off)for(i32 j=0;j<3;j++)off+=bo[j]*c->off[t[j]];f32 l=1.f/(sq(DOT(n,n))+1e-12f);for(i32 k=0;k<3;k++){c->cn[3*i+k]=n[k]*l;c->ce[3*i+k]=e_[k];}c->cg[i]=off+c->th;}}
static void pairs(Cloth*c){c->np=0;if(c->self<=0)return;const f32 r=c->self,s=1.f/(r*1.25f);for(i32 i=0;i<HB;i++)c->hd[i]=-1;for(i32 i=0;i<c->n;i++){f32*x=c->x+3*i;i32 a=(i32)fl(x[0]*s),b=(i32)fl(x[1]*s),e=(i32)fl(x[2]*s);for(i32 p=-1;p<2;p++)for(i32 q=-1;q<2;q++)for(i32 u=-1;u<2;u++)for(i32 j=c->hd[hash3(a+p,b+q,e+u)];j>=0;j=c->nx[j]){f32*y=c->x+3*j;f32 d0=x[0]-y[0],d1=x[1]-y[1],d2=x[2]-y[2],d=d0*d0+d1*d1+d2*d2;if(d<r*r*1.5f&&c->np<40000){c->pr[2*c->np]=i;c->pr[2*c->np+1]=j;c->np++;}}u32 h=hash3(a,b,e);c->nx[i]=c->hd[h];c->hd[h]=i;}}
static inline void link(f32*x,const f32*w,i32 a,i32 b,f32 L,f32 al,f32 am,i32 only){f32 W=w[a]+w[b];if(W==0)return;f32*p=x+3*a,*q=x+3*b;f32 dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],d=sq(dx*dx+dy*dy+dz*dz)+1e-9f,e=d-L;if(only&&e>0)return;f32 s=e/(d*(W+(e>0?al:am))),u=s*w[a],v=s*w[b];p[0]+=dx*u;p[1]+=dy*u;p[2]+=dz*u;q[0]-=dx*v;q[1]-=dy*v;q[2]-=dz*v;}
// 집은 점이 몸 안쪽이면 표면 바로 바깥으로 되돌린다. 천을 풀기 전에 해야 이웃 천을 몸속으로 끌고 들어가지 않는다
static void outside(Cloth*c,i32 i,f32 left){f32 gp=c->cg[i];if(gp>1e8f)return;f32*p=c->x+3*i,*n1=c->cn+3*i,*n2=c->ce+3*i,*o=c->cp+3*i,*m=c->cv+3*i,n[3],d=0;for(i32 k=0;k<3;k++)n[k]=n1[k]*left+n2[k]*(1-left);f32 l=1.f/(sq(DOT(n,n))+1e-9f);for(i32 k=0;k<3;k++){n[k]*=l;d+=(p[k]-(o[k]-m[k]*left))*n[k];}if(d>=gp)return;f32 t[3],L=0;for(i32 k=0;k<3;k++){t[k]=p[k]-(o[k]-m[k]*left)-n[k]*d;L+=t[k]*t[k];}L=sq(L);f32 u=L>.012f?.012f/L:1.f;/* 표면을 따라 한 장면에 1.2cm까지만 미끄러진다: 오목한 곳에서 살을 가로지르지 않는다 */for(i32 k=0;k<3;k++)p[k]=o[k]-m[k]*left+t[k]*u+n[k]*gp;}
// 한 장면(dt)을 S번으로 나눠 계산. pin: [점, x,y,z] 묶음은 JS가 w=0 으로 두고 위치를 pin 배열에 넣는다(지난 위치에서 이어 움직인다)
EXPORT(cloth_step) void cloth_step(i32 id,f32 dt,i32 S,f32 g){Cloth*c=C+id;f32 h=dt/S,ih=1.f/h;c->idt=1.f/dt;f32*x=c->x,*v=c->v,*q=c->q,*w=c->w;if(c->leash&&c->pin)for(i32 i=0;i<c->n;i++){f32 L=c->leash[i];if(L<=0||w[i]==0)continue;f32*p=x+3*i,*o=c->pin+3*i,e[3];for(i32 k=0;k<3;k++)e[k]=o[k]-p[k];f32 d=DOT(e,e);if(d<=L*L)continue;d=sq(d);f32 u=(1-L/d)*.6f;for(i32 k=0;k<3;k++){p[k]+=e[k]*u;v[3*i+k]*=.6f;}c->near[i]=-1;}
  if(c->grip)press(c,g,c->q);contacts(c);pairs(c);if(c->side)walls(c);f32 as=ih*ih/c->ks,ac=ih*ih/c->kc,ab=ih*ih/c->kb*(c->eco&&S>1?.25f:1.f),keep=1.f/(1.f+c->damp*h);memset(c->hit,0,c->n);
  for(i32 s=0;s<S;s++){f32 left=(f32)(S-s-1)/S;
    if(c->drag>0&&(!c->eco||s==0))for(i32 t=0;t<c->nt;t++){i32 a=c->t[3*t],b=c->t[3*t+1],e=c->t[3*t+2];f32*A=x+3*a,*E=x+3*b,*F=x+3*e;f32 u[3],z[3],r[3];for(i32 k=0;k<3;k++){u[k]=E[k]-A[k];z[k]=F[k]-A[k];r[k]=(v[3*a+k]+v[3*b+k]+v[3*e+k])*.3333f-c->wind[k];}f32 n[3]={u[1]*z[2]-u[2]*z[1],u[2]*z[0]-u[0]*z[2],u[0]*z[1]-u[1]*z[0]},A2=sq(DOT(n,n))+1e-12f,vn=DOT(r,n)/A2,f=-.5f*1.2f*c->drag*vn*(vn<0?-vn:vn)*A2*.5f/3.f/A2;/* 1/2 rho Cd |v|v A */
      i32 id3[3]={a,b,e};for(i32 k=0;k<3;k++){f32 m=f*w[id3[k]]*(c->eco?dt:h);f32 cap=.5f*(vn<0?-vn:vn)/A2;if(m>cap)m=cap;if(m<-cap)m=-cap;for(i32 j=0;j<3;j++)v[3*id3[k]+j]+=n[j]*m;}}
    for(i32 i=0;i<c->n;i++){f32*p=x+3*i;q[3*i]=p[0];q[3*i+1]=p[1];q[3*i+2]=p[2];if(w[i]==0){if(c->pin)for(i32 k=0;k<3;k++)p[k]+=(c->pin[3*i+k]-p[k])/(S-s);if(c->hand&&c->hand[i])outside(c,i,left);continue;}v[3*i+1]-=g*h;for(i32 k=0;k<3;k++)p[k]+=v[3*i+k]*h;}
    memset(c->lam,0,4*c->ne);for(i32 it=0;it<c->sweeps;it++)for(i32 z=0;z<c->ne;z++){i32 i=it&1?c->ne-1-z:z,a=c->e[2*i],b=c->e[2*i+1];f32 W=w[a]+w[b];if(W==0)continue;f32*p=x+3*a,*r=x+3*b;f32 dx=r[0]-p[0],dy=r[1]-p[1],dz=r[2]-p[2],d=sq(dx*dx+dy*dy+dz*dz)+1e-9f,e=d-c->l[i],al=(e>0?as:ac)/(c->es?c->es[i]:1.f),dl=(e-al*c->lam[i])/(W+al);c->lam[i]+=dl;dl/=d;f32 u=dl*w[a],k=dl*w[b];p[0]+=dx*u;p[1]+=dy*u;p[2]+=dz*u;r[0]-=dx*k;r[1]-=dy*k;r[2]-=dz*k;}
    if(!c->eco||s&1||S==1)for(i32 i=0;i<c->nh;i++){i32*o=c->h+4*i;const f32*K=c->hk+6*i;f32*X[4]={x+3*o[0],x+3*o[1],x+3*o[2],x+3*o[3]};f32 W=0,g_[3],sv[3];for(i32 k=0;k<4;k++)W+=w[o[k]]*K[k]*K[k];for(i32 k=0;k<3;k++)sv[k]=K[0]*X[0][k]+K[1]*X[1][k]+K[2]*X[2][k]+K[3]*X[3][k];
      if(K[5]>1e-4f||K[5]<-1e-4f){f32 a[3],b[3],e[3];for(i32 k=0;k<3;k++){a[k]=X[1][k]-X[0][k];b[k]=X[2][k]-X[0][k];e[k]=X[3][k]-X[0][k];}g_[0]=a[1]*b[2]-a[2]*b[1]+e[1]*a[2]-e[2]*a[1];g_[1]=a[2]*b[0]-a[0]*b[2]+e[2]*a[0]-e[0]*a[2];g_[2]=a[0]*b[1]-a[1]*b[0]+e[0]*a[1]-e[1]*a[0];f32 l=K[5]/(sq(DOT(g_,g_))+1e-12f);for(i32 k=0;k<3;k++)sv[k]-=g_[k]*l;}
      f32 m=-1.f/(W+ab/K[4]);for(i32 k=0;k<4;k++){f32 z=m*w[o[k]]*K[k];X[k][0]+=sv[0]*z;X[k][1]+=sv[1]*z;X[k][2]+=sv[2]*z;}}
    if(c->lim>0)for(i32 i=0;i<c->ne;i++){if(c->loose&&c->loose[i])continue;i32 a=c->e[2*i],b=c->e[2*i+1];f32*p=x+3*a,*r=x+3*b,d=0;for(i32 k=0;k<3;k++)d+=(r[k]-p[k])*(r[k]-p[k]);f32 T=c->l[i]*c->lim;if(d>T*T)link(x,w,a,b,T,0,0,0);}
    for(i32 i=0;i<c->np;i++){i32 a=c->pr[2*i],b=c->pr[2*i+1];f32*p=x+3*a,*r=x+3*b;f32 d0=r[0]-p[0],d1=r[1]-p[1],d2=r[2]-p[2],d=d0*d0+d1*d1+d2*d2;if(d>=c->self*c->self)continue;link(x,w,a,b,c->self,0,0,1);}
    for(i32 i=0;i<c->n;i++){f32 gp=c->cg[i];if(gp>1e8f||w[i]==0)continue;f32*p=x+3*i,*n1=c->cn+3*i,*n2=c->ce+3*i,*o=c->cp+3*i,*m=c->cv+3*i;f32 r[3],n[3];for(i32 k=0;k<3;k++)n[k]=n1[k]*left+n2[k]*(1-left);{f32 l=1.f/(sq(DOT(n,n))+1e-9f);n[0]*=l;n[1]*=l;n[2]*=l;}for(i32 k=0;k<3;k++)r[k]=p[k]-(o[k]-m[k]*left);f32 d=DOT(r,n)-gp;if(d>=0||d<-.06f)continue;
      f32 mv=DOT(m,n)/S,push=MIN(-d,.004f),out=MIN(-d,.004f+MAX(mv,0.f));/* 몸이 이 단계에 밀고 나온 만큼은 더 밀어낸다: 빠른 팔이 천을 앞지르지 않는다. 마찰은 그대로 */for(i32 k=0;k<3;k++)p[k]+=n[k]*out;c->hit[i]=1;f32 z[3];for(i32 k=0;k<3;k++)z[k]=p[k]-q[3*i+k]-m[k]/S;f32 zn=DOT(z,n);for(i32 k=0;k<3;k++)z[k]-=zn*n[k];f32 zl=sq(DOT(z,z))+1e-12f,N=c->grip?MAX(push,c->pf[i]*w[i]*h*h):push,f=MIN(1.f,(c->mk?c->mk[i]:c->mu)*N/zl);for(i32 k=0;k<3;k++)p[k]-=z[k]*f;}
    if(c->side)for(i32 i=0;i<c->n;i++)if(w[i])wall(c,i,x+3*i);
    for(i32 i=0;i<c->n;i++){if(w[i]==0){for(i32 k=0;k<3;k++)v[3*i+k]=(x[3*i+k]-q[3*i+k])*ih;continue;}f32 z[3]={0,0,0},near=c->cg[i]<1e8f?1.f:0.f;if(near>0)for(i32 k=0;k<3;k++)z[k]=c->cv[3*i+k]*c->idt; /* 몸 가까운 천은 몸과의 속도 차이만 줄인다: 몸을 따라가되 덜렁거리지 않는다 */
      f32 a=(x[3*i]-q[3*i])*ih,b=(x[3*i+1]-q[3*i+1])*ih,e=(x[3*i+2]-q[3*i+2])*ih,l=a*a+b*b+e*e,k=keep;if(l>64.f)k*=8.f/sq(l);v[3*i]=z[0]+(a-z[0])*k;v[3*i+1]=z[1]+(b-z[1])*k;v[3*i+2]=z[2]+(e-z[2])*k;}}}

// 몸을 누르는 힘(N). 멈춰 있을 때 천 한 점에 걸리는 힘(이웃 실이 당기는 힘 + 무게)은 몸이 받쳐 주는 힘과 같다.
// 충돌에서 밀어낸 양으로 재면, 한 번에 풀리는 당김을 놓쳐 실제보다 작게 나온다 (원통 검산에서 1/8)
static void press(Cloth*c,f32 g,f32*y){const f32*x=c->x;memset(c->pf,0,4*c->n);memset(y,0,12*c->n);
  for(i32 i=0;i<c->ne;i++){i32 a=3*c->e[2*i],b=3*c->e[2*i+1];f32 d[3]={x[b]-x[a],x[b+1]-x[a+1],x[b+2]-x[a+2]},l=sq(DOT(d,d))+1e-9f,e=l-c->l[i],k=(e>0?c->ks:c->kc)*(c->es?c->es[i]:1.f)*e/l;for(i32 j=0;j<3;j++){y[a+j]+=k*d[j];y[b+j]-=k*d[j];}}
  for(i32 i=0;i<c->n;i++){if(!c->hit[i]||c->w[i]==0)continue;f32*n=c->ce+3*i,l=sq(DOT(n,n))+1e-9f,p=-(y[3*i]*n[0]+(y[3*i+1]-g/c->w[i])*n[1]+y[3*i+2]*n[2])/l;c->pf[i]=p>0?p:0;}}
EXPORT(cloth_press) f32* cloth_press(i32 id,f32 g){press(C+id,g,C[id].q);return C[id].pf;}
