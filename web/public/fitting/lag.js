// 지연 기록을 받는 쇼핑몰 서버의 주소. 배포한 곳은 같은 주소의 /api 로 부르고, 내 컴퓨터에서는 4000 포트를 부른다
export const LAG_URL = location.hostname === "localhost" ? "http://localhost:4000/lag" : "/api/lag";
