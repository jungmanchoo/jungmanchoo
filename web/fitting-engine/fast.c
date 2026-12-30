// 화면 전용 빠른 풀이. 식과 푸는 순서는 cloth.c 의 cloth_step(eco=1)과 같고, 변을 한 번에 4개씩 푼다(SIMD).
// 압력을 재는 쪽은 cloth.c 만 쓴다: 이 파일을 바꿔도 압력 값은 달라지지 않는다
#include "cloth.c"
#include <wasm_simd128.h>
typedef v128_t V4;
#define LD(p) wasm_v128_load(p)
#define ST(p,v) wasm_v128_store(p,v)
#define S1(x) wasm_f32x4_splat(x)
#define ADD wasm_f32x4_add
#define SUB wasm_f32x4_sub
#define MUL wasm_f32x4_mul
#define DIV wasm_f32x4_div
static struct{f32*x,*v,*q,*hw;unsigned char*mix;i32 n,ne,ready;} Z[4];
static inline f32 dot3(V4 a,V4 b){V4 m=MUL(a,b);return wasm_f32x4_extract_lane(m,0)+wasm_f32x4_extract_lane(m,1)+wasm_f32x4_extract_lane(m,2);}
#define T4(a,b,c,d,X,Y,Q) V4 t0_=wasm_i32x4_shuffle(a,b,0,4,1,5),t1_=wasm_i32x4_shuffle(c,d,0,4,1,5),t2_=wasm_i32x4_shuffle(a,b,2,6,3,7),t3_=wasm_i32x4_shuffle(c,d,2,6,3,7);X=wasm_i64x2_shuffle(t0_,t1_,0,2);Y=wasm_i64x2_shuffle(t0_,t1_,1,3);Q=wasm_i64x2_shuffle(t2_,t3_,0,2)
#define W4(a,b,c,d) wasm_i64x2_shuffle(wasm_i32x4_shuffle(a,b,3,7,3,7),wasm_i32x4_shuffle(c,d,3,7,3,7),0,2)
static inline V4 cross3(V4 a,V4 b){V4 a1=wasm_i32x4_shuffle(a,a,1,2,0,3),b1=wasm_i32x4_shuffle(b,b,1,2,0,3),c=SUB(MUL(a,b1),MUL(a1,b));return wasm_i32x4_shuffle(c,c,1,2,0,3);}
// 새 옷을 넣을 때마다 부른다. 메모리를 되감은 뒤에는 앞서 잡아 둔 자리를 쓰면 안 된다
EXPORT(fast_init) void fast_init(i32 id){Cloth*c=C+id;Z[id].x=alloc(16*c->n);Z[id].v=alloc(16*c->n);Z[id].q=alloc(16*c->n);Z[id].hw=alloc(4*c->nh);Z[id].mix=alloc(c->ne/4+1);
  for(i32 g=0;g<c->ne/4;g++){i32*e=c->e+8*g,m=0;for(i32 a=0;a<8;a++)for(i32 b=a+1;b<8;b++)m|=e[a]==e[b];Z[id].mix[g]=m;}}
EXPORT(cloth_fast) void cloth_fast(i32 id,f32 dt,i32 S,f32 g){Cloth*c=C+id;const f32 h=dt/S,ih=1.f/h;const i32 n=c->n;c->idt=1.f/dt;f32*w=c->w,*x3=c->x,*v3=c->v;
  if(c->leash&&c->pin)for(i32 i=0;i<n;i++){f32 L=c->leash[i];if(L<=0||w[i]==0)continue;f32*p=x3+3*i,*o=c->pin+3*i,e[3];for(i32 k=0;k<3;k++)e[k]=o[k]-p[k];f32 d=DOT(e,e);if(d<=L*L)continue;d=sq(d);f32 u=(1-L/d)*.6f;for(i32 k=0;k<3;k++){p[k]+=e[k]*u;v3[3*i+k]*=.6f;}c->near[i]=-1;}
  contacts(c);pairs(c);if(c->side)walls(c);memset(c->hit,0,n);
  f32*x=Z[id].x,*v=Z[id].v,*q=Z[id].q,*hw=Z[id].hw;unsigned char*mix=Z[id].mix;
  for(i32 i=0;i<n;i++){x[4*i]=x3[3*i];x[4*i+1]=x3[3*i+1];x[4*i+2]=x3[3*i+2];x[4*i+3]=w[i];v[4*i]=v3[3*i];v[4*i+1]=v3[3*i+1];v[4*i+2]=v3[3*i+2];v[4*i+3]=0;}
  const f32 as=ih*ih/c->ks,ac=ih*ih/c->kc,ab=ih*ih/c->kb*(S>1?.25f:1.f),keep=1.f/(1.f+c->damp*h);const V4 xyz=wasm_i32x4_const(-1,-1,-1,0),As=S1(as),Ac=S1(ac),eps=S1(1e-9f),zero=S1(0),one=S1(1),Lm=S1(c->lim);
  for(i32 i=0;i<c->nh;i++){i32*o=c->h+4*i;const f32*K=c->hk+6*i;f32 W=0;for(i32 k=0;k<4;k++)W+=w[o[k]]*K[k]*K[k];hw[i]=-1.f/(W+ab/K[4]);}
  if(c->drag>0){const V4 wd=wasm_f32x4_make(c->wind[0],c->wind[1],c->wind[2],0);for(i32 t=0;t<c->nt;t++){i32*T=c->t+3*t;V4 A=LD(x+4*T[0]),u=SUB(LD(x+4*T[1]),A),z=SUB(LD(x+4*T[2]),A),r=SUB(MUL(ADD(ADD(LD(v+4*T[0]),LD(v+4*T[1])),LD(v+4*T[2])),S1(.3333f)),wd),N=cross3(u,z);f32 A2=sq(dot3(N,N))+1e-12f,vn=dot3(r,N)/A2,av=vn<0?-vn:vn,f=-.1f*c->drag*vn*av,cap=.5f*av/A2;N=wasm_v128_and(N,xyz);
    for(i32 k=0;k<3;k++){f32 m=f*w[T[k]]*dt;if(m>cap)m=cap;if(m<-cap)m=-cap;f32*o=v+4*T[k];ST(o,ADD(LD(o),MUL(N,S1(m))));}}}
  const V4 fall=wasm_f32x4_make(0,-g*h,0,0),H4=S1(h);
  for(i32 s=0;s<S;s++){f32 left=(f32)(S-s-1)/S;
    for(i32 i=0;i<n;i++){f32*p=x+4*i;V4 P=LD(p);ST(q+4*i,P);if(p[3]==0){if(c->pin)for(i32 k=0;k<3;k++)p[k]+=(c->pin[3*i+k]-p[k])/(S-s);if(c->hand&&c->hand[i]){f32*t=c->x+3*i;t[0]=p[0];t[1]=p[1];t[2]=p[2];outside(c,i,left);p[0]=t[0];p[1]=t[1];p[2]=t[2];}continue;}V4 U=ADD(LD(v+4*i),fall);ST(v+4*i,U);ST(p,ADD(P,MUL(U,H4)));}
    memset(c->lam,0,4*c->ne);const i32 G=c->ne/4;
    #define ONE(i) {i32 a=c->e[2*(i)],b=c->e[2*(i)+1];f32*p=x+4*a,*r=x+4*b,wa=p[3],wb=r[3],W=wa+wb;if(W!=0){f32 dx=r[0]-p[0],dy=r[1]-p[1],dz=r[2]-p[2],d=sq(dx*dx+dy*dy+dz*dz)+1e-9f,e=d-c->l[i],al=e>0?as:ac,dl=(e-al*c->lam[i])/(W+al);c->lam[i]+=dl;dl/=d;f32 u=dl*wa,k=dl*wb;p[0]+=dx*u;p[1]+=dy*u;p[2]+=dz*u;r[0]-=dx*k;r[1]-=dy*k;r[2]-=dz*k;}}
    #define GET(g) const i32*e=c->e+8*(g);f32*a0=x+4*e[0],*b0=x+4*e[1],*a1=x+4*e[2],*b1=x+4*e[3],*a2=x+4*e[4],*b2=x+4*e[5],*a3=x+4*e[6],*b3=x+4*e[7];V4 A0=LD(a0),B0=LD(b0),A1=LD(a1),B1=LD(b1),A2=LD(a2),B2=LD(b2),A3=LD(a3),B3=LD(b3),D0=wasm_v128_and(SUB(B0,A0),xyz),D1=wasm_v128_and(SUB(B1,A1),xyz),D2=wasm_v128_and(SUB(B2,A2),xyz),D3=wasm_v128_and(SUB(B3,A3),xyz),X,Y,Q;T4(D0,D1,D2,D3,X,Y,Q);V4 dd=ADD(ADD(MUL(X,X),MUL(Y,Y)),MUL(Q,Q));
    #define PUT(s_) {V4 u=MUL(s_,wa),k=MUL(s_,wb);\
      ST(a0,ADD(A0,MUL(D0,wasm_i32x4_shuffle(u,u,0,0,0,0))));ST(a1,ADD(A1,MUL(D1,wasm_i32x4_shuffle(u,u,1,1,1,1))));ST(a2,ADD(A2,MUL(D2,wasm_i32x4_shuffle(u,u,2,2,2,2))));ST(a3,ADD(A3,MUL(D3,wasm_i32x4_shuffle(u,u,3,3,3,3))));\
      ST(b0,SUB(B0,MUL(D0,wasm_i32x4_shuffle(k,k,0,0,0,0))));ST(b1,SUB(B1,MUL(D1,wasm_i32x4_shuffle(k,k,1,1,1,1))));ST(b2,SUB(B2,MUL(D2,wasm_i32x4_shuffle(k,k,2,2,2,2))));ST(b3,SUB(B3,MUL(D3,wasm_i32x4_shuffle(k,k,3,3,3,3))));}
    for(i32 it=0;it<c->sweeps;it++){const i32 back=it&1;if(back)for(i32 i=c->ne-1;i>=4*G;i--)ONE(i)
      for(i32 z=0;z<G;z++){const i32 g_=back?G-1-z:z;if(mix[g_]){for(i32 k=0;k<4;k++){i32 i=4*g_+(back?3-k:k);ONE(i)}continue;}
        GET(g_)V4 wa=W4(A0,A1,A2,A3),wb=W4(B0,B1,B2,B3),W=ADD(wa,wb),d=ADD(wasm_f32x4_sqrt(dd),eps),E=SUB(d,LD(c->l+4*g_)),al=wasm_v128_bitselect(As,Ac,wasm_f32x4_gt(E,zero)),lam=LD(c->lam+4*g_),dl=DIV(SUB(E,MUL(al,lam)),ADD(W,al));ST(c->lam+4*g_,ADD(lam,dl));V4 s_=DIV(dl,d);PUT(s_)}
      if(!back)for(i32 i=4*G;i<c->ne;i++)ONE(i)}
    if(s&1||S==1)for(i32 i=0;i<c->nh;i++){i32*o=c->h+4*i;const f32*K=c->hk+6*i;f32*p0=x+4*o[0],*p1=x+4*o[1],*p2=x+4*o[2],*p3=x+4*o[3];V4 X0=LD(p0),X1=LD(p1),X2=LD(p2),X3=LD(p3),k4=LD(K),sv=ADD(ADD(MUL(X0,wasm_i32x4_shuffle(k4,k4,0,0,0,0)),MUL(X1,wasm_i32x4_shuffle(k4,k4,1,1,1,1))),ADD(MUL(X2,wasm_i32x4_shuffle(k4,k4,2,2,2,2)),MUL(X3,wasm_i32x4_shuffle(k4,k4,3,3,3,3))));
      if(K[5]>1e-4f||K[5]<-1e-4f){V4 a=SUB(X1,X0),b=SUB(X2,X0),e=SUB(X3,X0),N=cross3(a,SUB(b,e));f32 l=K[5]/(sq(dot3(N,N))+1e-12f);sv=SUB(sv,MUL(N,S1(l)));}
      sv=wasm_v128_and(MUL(sv,S1(hw[i])),xyz);ST(p0,ADD(X0,MUL(sv,S1(p0[3]*K[0]))));ST(p1,ADD(X1,MUL(sv,S1(p1[3]*K[1]))));ST(p2,ADD(X2,MUL(sv,S1(p2[3]*K[2]))));ST(p3,ADD(X3,MUL(sv,S1(p3[3]*K[3]))));}
    // 늘어남 한계: 대부분의 변은 한계 안이라 4개를 한꺼번에 보고 넘어간다
    #define LIM(i) {i32 a=c->e[2*(i)],b=c->e[2*(i)+1];f32*p=x+4*a,*r=x+4*b,W=p[3]+r[3],T=c->l[i]*c->lim,dx=r[0]-p[0],dy=r[1]-p[1],dz=r[2]-p[2],d=dx*dx+dy*dy+dz*dz;if(d>T*T&&W!=0){d=sq(d)+1e-9f;f32 u=(d-T)/(d*W),k=u*r[3];u*=p[3];p[0]+=dx*u;p[1]+=dy*u;p[2]+=dz*u;r[0]-=dx*k;r[1]-=dy*k;r[2]-=dz*k;}}
    if(c->lim>0){for(i32 z=0;z<G;z++){GET(z)V4 T=MUL(LD(c->l+4*z),Lm);if(!wasm_v128_any_true(wasm_f32x4_gt(dd,MUL(T,T))))continue;for(i32 k=0;k<4;k++)LIM(4*z+k)}for(i32 i=4*G;i<c->ne;i++)LIM(i)}
    for(i32 i=0;i<c->np;i++){f32*p=x+4*c->pr[2*i],*r=x+4*c->pr[2*i+1],d0=r[0]-p[0],d1=r[1]-p[1],d2=r[2]-p[2],d=d0*d0+d1*d1+d2*d2,W=p[3]+r[3];if(d>=c->self*c->self||W==0)continue;d=sq(d)+1e-9f;f32 u=(d-c->self)/(d*W),k=u*r[3];u*=p[3];p[0]+=d0*u;p[1]+=d1*u;p[2]+=d2*u;r[0]-=d0*k;r[1]-=d1*k;r[2]-=d2*k;}
    for(i32 i=0;i<n;i++){f32 gp=c->cg[i];f32*p=x+4*i;if(gp>1e8f||p[3]==0)continue;f32*n1=c->cn+3*i,*n2=c->ce+3*i,*o=c->cp+3*i,*m=c->cv+3*i,r[3],n_[3];for(i32 k=0;k<3;k++){n_[k]=n1[k]*left+n2[k]*(1-left);r[k]=p[k]-(o[k]-m[k]*left);}
      /* 법선 길이로 나누기 전에 먼저 본다: 떨어져 있는 점은 여기서 끝난다 */f32 rn=DOT(r,n_),nn=DOT(n_,n_);if(rn>=0&&rn*rn>=gp*gp*nn)continue;f32 l=1.f/(sq(nn)+1e-9f),d=rn*l-gp;if(d>=0||d<-.06f)continue;n_[0]*=l;n_[1]*=l;n_[2]*=l;
      f32 mv=DOT(m,n_)/S,push=MIN(-d,.004f),out=MIN(-d,.004f+MAX(mv,0.f));for(i32 k=0;k<3;k++)p[k]+=n_[k]*out;c->hit[i]=1;f32 z[3];for(i32 k=0;k<3;k++)z[k]=p[k]-q[4*i+k]-m[k]/S;f32 zn=DOT(z,n_);for(i32 k=0;k<3;k++)z[k]-=zn*n_[k];f32 zl=sq(DOT(z,z))+1e-12f,f=MIN(1.f,(c->mk?c->mk[i]:c->mu)*push/zl);for(i32 k=0;k<3;k++)p[k]-=z[k]*f;}
    if(c->side)for(i32 i=0;i<n;i++)if(w[i])wall(c,i,x+4*i);
    const V4 I4=S1(ih);for(i32 i=0;i<n;i++){V4 U=MUL(wasm_v128_and(SUB(LD(x+4*i),LD(q+4*i)),xyz),I4);if(w[i]==0){ST(v+4*i,U);continue;}f32 k=keep,l=dot3(U,U);if(l>64.f)k*=8.f/sq(l);if(c->cg[i]<1e8f){V4 z=MUL(wasm_f32x4_make(c->cv[3*i],c->cv[3*i+1],c->cv[3*i+2],0),S1(c->idt));U=ADD(z,MUL(SUB(U,z),S1(k)));}else U=MUL(U,S1(k));ST(v+4*i,U);}}
  for(i32 i=0;i<n;i++)for(i32 k=0;k<3;k++){x3[3*i+k]=x[4*i+k];v3[3*i+k]=v[4*i+k];}}
