// 엔진을 이론값과 비교한다: gcc -O3 test.c -lm && ./a.out
#include <stdio.h>
#include <time.h>
#include "cloth.c"
static void grid(int id,int R,int Cc,float L,float gsm,float*x,float*w,int*e,float*l,int*ne,int*h,int*nh,int*t,int*nt){int n=0,m=0,k=0;*ne=*nh=*nt=0;
 for(int r=0;r<=R;r++)for(int c=0;c<=Cc;c++){x[3*n]=c*L;x[3*n+1]=0;x[3*n+2]=r*L;float a=L*L*((r==0||r==R)?.5f:1)*((c==0||c==Cc)?.5f:1);w[n]=1/(a*gsm/1000);n++;}
 #define I(r,c) ((r)*(Cc+1)+(c))
 for(int r=0;r<=R;r++)for(int c=0;c<=Cc;c++){if(c<Cc){e[2*m]=I(r,c);e[2*m+1]=I(r,c+1);l[m++]=L;}if(r<R){e[2*m]=I(r,c);e[2*m+1]=I(r+1,c);l[m++]=L;}if(r<R&&c<Cc){e[2*m]=I(r,c);e[2*m+1]=I(r+1,c+1);l[m++]=L*1.41421356f;t[3**nt]=I(r,c);t[3**nt+1]=I(r+1,c);t[3**nt+2]=I(r,c+1);(*nt)++;t[3**nt]=I(r,c+1);t[3**nt+1]=I(r+1,c);t[3**nt+2]=I(r+1,c+1);(*nt)++;}
  }*ne=m;
 for(int a=0;a<*nt;a++)for(int u=0;u<3;u++){int p=t[3*a+u],q=t[3*a+(u+1)%3],o=t[3*a+(u+2)%3];for(int b=a+1;b<MIN(*nt,a+2*Cc+4);b++)for(int v=0;v<3;v++)if(t[3*b+v]==q&&t[3*b+(v+1)%3]==p){h[4*k]=p;h[4*k+1]=q;h[4*k+2]=o;h[4*k+3]=t[3*b+(v+2)%3];k++;}}*nh=k;}
#define N 20000
static float x[3*N],w[N],l[6*N],pin[3*N];static int e[12*N],h[12*N],t[12*N];
int main(){int ne,nh,nt;
 { // 1. 자유 낙하 0.3초: 이론 0.5 g t^2
  grid(0,4,4,.015f,300,x,w,e,l,&ne,h,&nh,t,&nt);cloth_init(0,25,ne,nh,nt,x,w,e,l,h,t,0,x);cloth_set(0,2000,50,2e-5f,.3f,.003f,0,0,0,0);for(int f=0;f<18;f++)cloth_step(0,1/60.f,10,9.81f);printf("free fall 0.3s: %.4f m (theory %.4f)\n",-x[1],.5*9.81*.09);}
 { // 2. 매단 천의 늘어남: 이론 rho g L^2 / 2k (단위 폭)
  for(int q=0;q<3;q++){float k=(float[]){60,150,600}[q];int R=40,Cc=6;float L=.015f;grid(0,R,Cc,L,300,x,w,e,l,&ne,h,&nh,t,&nt);for(int i=0;i<(R+1)*(Cc+1);i++){float z=x[3*i+2];x[3*i+1]=-z;x[3*i+2]=0;}for(int c=0;c<=Cc;c++)w[c]=0;
   int m=0;for(int i=0;i<ne;i++){int d=(l[i]>L*1.2f);if(d)continue;e[2*m]=e[2*i];e[2*m+1]=e[2*i+1];l[m++]=l[i];}cloth_init(0,(R+1)*(Cc+1),m,0,nt,x,w,e,l,h,t,0,x);cloth_set(0,k,k,1e-6f,.3f,.003f,0,2,0,0);float th=.3f*9.81f*(R*L)*(R*L)/2/k*Cc*L/((Cc+1)*L);
   for(int f=0;f<600;f++)cloth_step(0,1/60.f,12,9.81f);float a=0;for(int c=0;c<=Cc;c++)a+=-x[3*(R*(Cc+1)+c)+1]/(Cc+1);printf("hanging stretch k=%g: %.2f mm (theory %.2f)\n",k,1000*(a-R*L),1000*th);}}
 { // 3. 뻣뻣함 보정: 끝이 늘어지는 모양 (외팔보) 처짐 = w L^4 / 8B
  for(int q=0;q<3;q++){float kb=(float[]){2e-5f,1e-4f,4e-4f}[q];int R=q?(q>1?8:6):5,Cc=6;float L=.01f;grid(0,R,Cc,L,300,x,w,e,l,&ne,h,&nh,t,&nt);for(int c=0;c<2*(Cc+1);c++)w[c]=0;cloth_init(0,(R+1)*(Cc+1),ne,nh,nt,x,w,e,l,h,t,0,x);cloth_set(0,5000,5000,kb,.3f,.003f,0,3,0,0);for(int f=0;f<900;f++)cloth_step(0,1/60.f,12,9.81f);float d=-x[3*(R*(Cc+1)+3)+1],Lb=(R-1)*L;printf("cantilever B=%g: droop %.2f mm (small-angle theory %.2f), len %.0f\n",kb,1000*d,1000*.3f*9.81f*Lb*Lb*Lb*Lb/8/kb,1000*Lb);}}
 { // 4. 마찰: 기울기 a 에서 미끄러질 조건 tan a > mu
  static float br[12]={-2,0,-2,2,0,-2,2,0,2,-2,0,2},bw[16];static unsigned short bi[16];static int bt[6]={0,2,1,0,3,2};static float off[4];for(int i=0;i<4;i++)bw[4*i]=1;int G=100;static float P[3*10300],W[4*10300],O[10300];static unsigned short J[4*10300];static int T_[6*10300];int k=0,z=0;for(int i=0;i<=G;i++)for(int j=0;j<=G;j++){P[3*k]=(j-G/2)*.02f;P[3*k+1]=0;P[3*k+2]=(i-G/2)*.02f;W[4*k]=1;k++;}for(int i=0;i<G;i++)for(int j=0;j<G;j++){int a=i*(G+1)+j;T_[z++]=a;T_[z++]=a+G+1;T_[z++]=a+1;T_[z++]=a+1;T_[z++]=a+G+1;T_[z++]=a+G+2;}
  for(int q=0;q<2;q++){float an=(q?21.8f:12.f)*3.14159f/180,mu=.3f;fresh=1;body_init(k,z/3,P,J,W,T_,O);float cs=cosf(an),sn=sinf(an),M[16]={cs,-sn,0,0,sn,cs,0,0,0,0,1,0,0,0,0,1};body_pose(M);grid(0,6,6,.015f,300,x,w,e,l,&ne,h,&nh,t,&nt);for(int i=0;i<49;i++){float a=x[3*i]-.5f,b=.0031f,c=x[3*i+2]-.045f;x[3*i]=cs*a+sn*b;x[3*i+1]=-sn*a+cs*b;x[3*i+2]=c;}float x0=x[3*24];cloth_init(0,49,ne,nh,nt,x,w,e,l,h,t,0,x);cloth_set(0,2000,500,2e-5f,mu,.003f,0,0,0,0);for(int f=0;f<30;f++){body_pose(M);cloth_step(0,1/60.f,12,9.81f);}
   float s=(x[3*24]-x0)/cs,a=9.81f*(sn-mu*cs);printf("slope %.1f deg mu .3: slid %.1f mm (theory %.1f)\n",an*57.2958,1000*s,a>0?1000*.5*a*.25:0);if(!q){float F=0,m=0;for(int f=0;f<30;f++){body_pose(M);cloth_step(0,1/60.f,12,9.81f);for(int i=0;i<49;i++)F+=cloth_press(0,9.81f)[i]/30;}for(int i=0;i<49;i++)m+=1/w[i];printf("눌림: contact force %.4f N (theory %.4f)\n",F,m*9.81f*cs);}}}
 { int R=78,Cc=80;grid(0,R,Cc,.015f,300,x,w,e,l,&ne,h,&nh,t,&nt);w[0]=w[Cc]=0;int n=(R+1)*(Cc+1);cloth_init(0,n,ne,nh,nt,x,w,e,l,h,t,0,x);cloth_set(0,2000,50,2e-5f,.3f,.003f,1,.5f,.009f,1.1f);clock_t c0=clock();for(int f=0;f<60;f++)cloth_step(0,1/60.f,12,9.81f);printf("%d points, 12 substeps: %.2f ms/frame\n",n,1000.*(clock()-c0)/CLOCKS_PER_SEC/60);}
}
