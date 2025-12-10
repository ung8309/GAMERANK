import express from "express";
import axios from "axios";
import dotenv from "dotenv";
import cors from "cors";
import pool from "./db.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public")); 

const STEAM_API_KEY = process.env.STEAM_API_KEY;
const PORT = process.env.PORT || 3000;


app.get("/api/steam/most-played", async (req, res) => {
  try {
    const url =
      "https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/";

    
    const response = await axios.get(url, {
      params: {
        key: STEAM_API_KEY,
      },
    });

    const ranks = response.data.response.ranks || [];
    const top20 = ranks.slice(0, 20);

    
    const result = await Promise.all(
      top20.map(async (game) => {
        try {
          const detailUrl = "https://store.steampowered.com/api/appdetails";
          const detailRes = await axios.get(detailUrl, {
            params: {
              appids: game.appid,
              cc: "kr",
              l: "korean",
            },
          });

          const appData = detailRes.data[game.appid];
          const data = appData && appData.success ? appData.data : null;

          return {
            순위: game.rank,
            게임이름: data?.name || "알 수 없음",
            동시접속자수: game.peak_in_game,
            지난주순위: game.last_week_rank,
            썸네일: data?.header_image || null,
            
          };
        } catch (e) {
          
          return {
            순위: game.rank,
            게임이름: "알 수 없음",
            동시접속자수: game.peak_in_game,
            지난주순위: game.last_week_rank,
            썸네일: null,
          };
        }
      })
    );

    res.json(result);
  } catch (err) {
    console.error("스팀 인기 게임 오류:", err.message);
    res.status(500).json({ 메시지: "스팀 인기 게임 조회 중 오류가 발생했습니다." });
  }
});


app.get("/api/steam/game/:appid", async (req, res) => {
  const appid = req.params.appid;

  try {
    const url = "https://store.steampowered.com/api/appdetails";

    const response = await axios.get(url, {
      params: {
        appids: appid,
        cc: "kr",
        l: "korean",
      },
    });

    const item = response.data[appid];

    if (!item || !item.success) {
      return res.status(404).json({ 메시지: "해당 게임을 찾을 수 없습니다." });
    }

    const data = item.data;

    
    res.json(data);
  } catch (err) {
    console.error("게임 상세 오류:", err.message);
    res.status(500).json({ 메시지: "게임 상세 조회 중 오류가 발생했습니다." });
  }
});


app.get("/api/reviews/:appid", async (req, res) => {
  const appid = req.params.appid;

  try {
    const [rows] = await pool.query(
      `
      SELECT
        nickname AS 닉네임,
        rating   AS 별점,
        body     AS 내용,
        created_at AS 작성시간
      FROM reviews
      WHERE steam_appid = ?
      ORDER BY created_at DESC
      `,
      [appid]
    );

    res.json(rows);
  } catch (err) {
    console.error("리뷰 조회 DB 오류:", err);
    res.status(500).json({ 메시지: "리뷰 조회 중 DB 오류가 발생했습니다." });
  }
});


app.post("/api/reviews/:appid", async (req, res) => {
  const appid = req.params.appid;
  const { nickname, rating, body } = req.body;

  if (!nickname || !rating || !body) {
    return res.status(400).json({
      메시지: "nickname, rating, body는 모두 필수입니다.",
    });
  }

  try {
    const [result] = await pool.query(
      `
      INSERT INTO reviews (steam_appid, nickname, rating, body)
      VALUES (?, ?, ?, ?)
      `,
      [appid, nickname, rating, body]
    );

    res.status(201).json({
      아이디: result.insertId,
      게임ID: appid,
      닉네임: nickname,
      별점: rating,
      내용: body,
    });
  } catch (err) {
    console.error("리뷰 작성 DB 오류:", err);
    res.status(500).json({ 메시지: "리뷰 작성 중 DB 오류가 발생했습니다." });
  }
});

app.listen(PORT, () => {
  console.log(`✅ 서버가 실행 중입니다: http://localhost:${PORT}`);
});
