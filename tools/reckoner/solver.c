#include <string.h>
#include <stdlib.h>
static int dig(int v,int L,int j){static const int p[5]={1,10,100,1000,10000};return v/p[L-1-j]%10;}
static unsigned char DG[5][10000][4];
static int dist(int v,int L){int m=0;for(int j=0;j<L;j++){int b=1<<dig(v,L,j);if(m&b)return 0;m|=b;}return 1;}
static int isq(int v){for(int i=1;i*i<=v;i++)if(i*i==v)return 1;return 0;}
static int icu(int v){for(int i=1;i*i*i<=v;i++)if(i*i*i==v)return 1;return 0;}
static int ipr(int v){if(v<2)return 0;for(int i=2;i*i<=v;i++)if(v%i==0)return 0;return 1;}
static int dsum(int v){int s=0;while(v){s+=v%10;v/=10;}return s;}
static int rv(int v){int s=0;while(v){s=s*10+v%10;v/=10;}return s;}
static short LST[5][4600];static int LN[5];static char PR[10000],SQ[10000],CU[10000],DS[10000];static int inited=0;
static void init(){for(int L=2;L<5;L++){int lo=L==2?10:L==3?100:1000;for(int v=lo;v<lo*10;v++)if(dist(v,L))LST[L][LN[L]++]=v;}for(int v=1;v<10000;v++){PR[v]=ipr(v);SQ[v]=isq(v);CU[v]=icu(v);DS[v]=dsum(v);}for(int L=2;L<5;L++)for(int v=0;v<10000;v++)for(int j=0;j<L;j++)DG[L][v][j]=dig(v,L,j);inited=1;}
/* types:0 none 1 fact 2 square 3 cube 4 prime 5 mult 6 ds 7 times 8 plus 9 rev 10 sum */
int solve(int n,int*len,int*cell,int*ty,int*a,int*b,int*nc,int*rounds){
 static __thread short D[12][4600];static __thread char in[12][10001];if(!inited)init();int c[12];int m[25];memset(m,0,sizeof m);memset(in,0,sizeof in);
 for(int i=0;i<n;i++){int L=len[i],lo=1;for(int k=1;k<L;k++)lo*=10;c[i]=0;for(int j=0;j<L;j++)m[cell[i*4+j]]=1023;
  for(int z=0;z<LN[L];z++){int v=LST[L][z];int t=ty[i],o=1;if(t==1)o=v==a[i];else if(t==2)o=SQ[v];else if(t==3)o=CU[v];else if(t==4)o=PR[v];else if(t==5)o=v%a[i]==0;else if(t==6)o=DS[v]==a[i];if(t==11)o=v%a[i]==0&&DS[v]==b[i];else if(t==12)o=PR[v]&&DS[v]==a[i];if(o){D[i][c[i]++]=v;in[i][v]=1;}}
  if(!c[i])return 99;}
 int ch=1,r=0;
#define FILT(i,cond) {int w=0;for(int q=0;q<c[i];q++){int v=D[i][q];if(cond)D[i][w++]=v;else{in[i][v]=0;ch=1;}}c[i]=w;if(!w)return 99;}
#define IN(i,v) ((v)>0&&(v)<10000&&in[i][v])
 while(ch){ch=0;r++;
  for(int i=0;i<n;i++){int L=len[i],*C=cell+i*4;
   int w=0;int u[4]={0,0,0,0};for(int q=0;q<c[i];q++){int v=D[i][q],o=1;for(int j=0;j<L;j++)if(!(m[C[j]]>>DG[L][v][j]&1)){o=0;break;}if(o){D[i][w++]=v;for(int j=0;j<L;j++)u[j]|=1<<DG[L][v][j];}else{in[i][v]=0;ch=1;}}
   c[i]=w;if(!w)return 99;for(int j=0;j<L;j++)if((m[C[j]]&u[j])!=m[C[j]]){m[C[j]]&=u[j];ch=1;}}
  for(int x=0;x<25;x++)if(m[x]&&!(m[x]&(m[x]-1)))for(int y=0;y<25;y++)if(y!=x&&m[y]&&(x/5==y/5||x%5==y%5)&&(m[y]&m[x])){m[y]&=~m[x];ch=1;if(!m[y])return 99;}
  for(int i=0;i<n;i++){int t=ty[i],j,k;
   if(t==7){j=b[i];k=a[i];FILT(i,v%k==0&&IN(j,v/k));FILT(j,IN(i,v*k));}
   else if(t==8){j=b[i];k=a[i];FILT(i,IN(j,v-k));FILT(j,IN(i,v+k));}
   else if(t==9){j=b[i];FILT(i,IN(j,rv(v)));FILT(j,IN(i,rv(v)));}
   else if(t==10||t==13){j=a[i];k=b[i];if((long)c[j]*c[k]<400000){static __thread char A[3][10001];memset(A,0,sizeof A);for(int x=0;x<c[j];x++)for(int y=0;y<c[k];y++){int s=t==10?D[j][x]+D[k][y]:D[j][x]*D[k][y];if(IN(i,s)){A[0][s]=A[1][D[j][x]]=A[2][D[k][y]]=1;}}FILT(i,A[0][v]);FILT(j,A[1][v]);FILT(k,A[2][v]);}}}
 }
 int z=0;for(int x=0;x<25;x++)if(m[x]&(m[x]-1))z++;*rounds=r;return z;}
