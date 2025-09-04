import { createObjectCsvWriter } from "csv-writer";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import {
  CommentCrawlResult,
  CommentSearchConfig,
  CommentWriteConfig,
  CrawlConfig,
  CrawlResult,
  CsvOptions,
  VideoInfo,
} from "./types";

/**
 * 사용자로부터 입력을 받는 유틸리티 함수
 * @param question - 사용자에게 표시할 질문
 * @returns 사용자가 입력한 문자열
 */
export function askQuestion(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/**
 * 사용자로부터 크롤링 설정을 입력받는 함수
 * @returns 크롤링 설정 객체
 */
export async function getUserInput(): Promise<CrawlConfig> {
  console.log("=== 유튜브 크롤러 설정 ===\n");

  // 검색 태그 입력받기
  const searchTag = await askQuestion("검색할 태그를 입력하세요: ");

  // 스크롤 횟수 입력받기
  let scrollCount: number;
  while (true) {
    const scrollInput = await askQuestion(
      "스크롤 횟수를 입력하세요 (숫자만): "
    );
    scrollCount = parseInt(scrollInput);
    if (!isNaN(scrollCount) && scrollCount > 0) {
      break;
    }
    console.log("올바른 숫자를 입력해주세요 (1 이상의 정수).");
  }

  return {
    searchTag,
    scrollCount,
    scrollDelay: 2000, // 기본 2초 대기
    pageLoadDelay: 3000, // 기본 3초 대기
  };
}

/**
 * 영상 정보를 콘솔에 보기 좋게 출력하는 함수
 * @param videos - 출력할 영상 정보 배열
 * @param searchTag - 검색에 사용된 태그
 */
export function displayResults(videos: VideoInfo[], searchTag: string): void {
  console.log(
    `\n=== '${searchTag}' 검색 결과 (총 ${videos.length}개 영상) ===\n`
  );

  videos.forEach((video, index) => {
    console.log(`${index + 1}. ${video.title}`);
    console.log(`   채널: ${video.channelName}`);
    console.log(`   조회수: ${video.viewCount}`);
    console.log(`   URL: ${video.url}`);
    if (video.commentCount) {
      console.log(`   댓글: ${video.commentCount}`);
    }
    if (video.duration) {
      console.log(`   길이: ${video.duration}`);
    }
    if (video.uploadDate) {
      console.log(`   업로드: ${video.uploadDate}`);
    }
    console.log(`   미리보기: ${video.thumbnail}`);
    console.log(""); // 빈 줄 추가
  });
}

/**
 * 영상 데이터를 HTML 보고서로 저장하는 함수
 * @param videos - 저장할 영상 정보 배열
 * @param searchTag - 검색에 사용된 태그
 * @param options - HTML 저장 옵션
 * @returns 저장된 파일의 전체 경로
 */
export async function saveToHTML(
  videos: VideoInfo[],
  searchTag: string,
  options?: CsvOptions
): Promise<string> {
  // results 폴더가 없으면 생성
  const resultsDir = path.join(process.cwd(), "results");
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const fileName = options?.fileName || "youtube_report.html";
  const filePath = options?.filePath || resultsDir;
  const fullPath = path.join(filePath, fileName);

  const htmlContent = generateHTMLReport(videos, searchTag);

  try {
    require("fs").writeFileSync(fullPath, htmlContent, "utf8");
    console.log(`✅ HTML 보고서가 저장되었습니다: ${fullPath}`);
    return fullPath;
  } catch (error) {
    console.error("❌ HTML 파일 저장 중 오류가 발생했습니다:", error);
    throw error;
  }
}

/**
 * HTML 보고서 내용을 생성하는 함수
 * @param videos - 영상 정보 배열
 * @param searchTag - 검색 태그
 * @returns HTML 문자열
 */
function generateHTMLReport(videos: VideoInfo[], searchTag: string): string {
  const currentDate = new Date().toLocaleString("ko-KR");

  return `
<!DOCTYPE html>
<html lang="ko">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>유튜브 크롤링 보고서 - ${searchTag}</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #ffeaa7 0%, #fdcb6e 100%);
            min-height: 100vh;
            padding: 20px;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
            background: white;
            border-radius: 20px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        
        .header {
            background: linear-gradient(135deg, #f39c12 0%, #e67e22 100%);
            color: white;
            padding: 40px;
            text-align: center;
        }
        
        .header h1 {
            font-size: 2.5rem;
            margin-bottom: 10px;
            font-weight: 700;
        }
        
        .header p {
            font-size: 1.2rem;
            opacity: 0.9;
        }
        
        .stats {
            display: flex;
            justify-content: space-around;
            padding: 30px;
            background: #f8f9fa;
            border-bottom: 1px solid #e9ecef;
        }
        
        .stat-item {
            text-align: center;
        }
        
        .stat-number {
            font-size: 2rem;
            font-weight: bold;
            color: #e67e22;
            display: block;
        }
        
        .stat-label {
            color: #6c757d;
            margin-top: 5px;
        }
        
        .videos-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
            gap: 20px;
            padding: 30px;
        }
        
        .video-card {
            border: 1px solid #e9ecef;
            border-radius: 15px;
            overflow: hidden;
            transition: all 0.3s ease;
            background: white;
        }
        
        .video-card:hover {
            transform: translateY(-5px);
            box-shadow: 0 15px 30px rgba(0,0,0,0.15);
        }
        
        .video-thumbnail {
            width: 100%;
            height: 200px;
            object-fit: cover;
            background: #f8f9fa;
        }
        
        .video-content {
            padding: 20px;
        }
        
        .video-title {
            font-size: 1.1rem;
            font-weight: 600;
            color: #333;
            margin-bottom: 10px;
            line-height: 1.4;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
        
        .video-meta {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 15px;
        }
        
        .channel-name {
            color: #666;
            font-size: 0.9rem;
            font-weight: 500;
        }
        
        .view-count {
            color: #888;
            font-size: 0.85rem;
        }
        
        .video-stats {
            display: flex;
            gap: 15px;
            margin-bottom: 15px;
            font-size: 0.85rem;
            color: #666;
        }
        
        .watch-button {
            display: inline-block;
            background: linear-gradient(135deg, #f39c12, #e67e22);
            color: white;
            padding: 10px 20px;
            text-decoration: none;
            border-radius: 25px;
            font-weight: 500;
            transition: all 0.3s ease;
            text-align: center;
        }
        
        .watch-button:hover {
            background: linear-gradient(135deg, #e67e22, #d35400);
            transform: scale(1.05);
        }
        
        .footer {
            text-align: center;
            padding: 30px;
            background: #f8f9fa;
            color: #6c757d;
            border-top: 1px solid #e9ecef;
        }
        
        .no-thumbnail {
            width: 100%;
            height: 200px;
            background: linear-gradient(135deg, #f39c12, #e67e22);
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 1.2rem;
            font-weight: bold;
        }
        
        @media (max-width: 768px) {
            .header h1 {
                font-size: 2rem;
            }
            
            .stats {
                flex-direction: column;
                gap: 20px;
            }
            
            .videos-grid {
                grid-template-columns: 1fr;
                padding: 20px;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🎬 유튜브 크롤링 보고서</h1>
            <p>"${searchTag}" 검색 결과</p>
        </div>
        
        <div class="stats">
            <div class="stat-item">
                <span class="stat-number">${videos.length}</span>
                <div class="stat-label">총 영상 수</div>
            </div>
            <div class="stat-item">
                <span class="stat-number">${searchTag}</span>
                <div class="stat-label">검색 키워드</div>
            </div>
            <div class="stat-item">
                <span class="stat-number">${currentDate}</span>
                <div class="stat-label">생성 시간</div>
            </div>
        </div>
        
        <div class="videos-grid">
            ${videos
              .map(
                (video, index) => `
                <div class="video-card">
                    ${
                      video.thumbnail && video.thumbnail !== "썸네일 없음"
                        ? `<img src="${video.thumbnail}" alt="${video.title}" class="video-thumbnail" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">`
                        : ""
                    }
                    <div class="no-thumbnail" style="${
                      video.thumbnail && video.thumbnail !== "썸네일 없음"
                        ? "display: none;"
                        : "display: flex;"
                    }">
                        🎥 YouTube
                    </div>
                    
                    <div class="video-content">
                        <h3 class="video-title">${video.title}</h3>
                        
                        <div class="video-meta">
                            <span class="channel-name">📺 ${
                              video.channelName
                            }</span>
                            <span class="view-count">👀 ${
                              video.viewCount
                            }</span>
                        </div>
                        
                        <div class="video-stats">
                            ${
                              video.duration
                                ? `<span>⏱️ ${video.duration}</span>`
                                : ""
                            }
                            ${
                              video.uploadDate
                                ? `<span>📅 ${video.uploadDate}</span>`
                                : ""
                            }
                        </div>
                        
                        <a href="${
                          video.url
                        }" target="_blank" class="watch-button">
                            ▶️ 동영상 보기
                        </a>
                    </div>
                </div>
            `
              )
              .join("")}
        </div>
        
        <div class="footer">
            <p>🤖 유튜브 크롤러로 생성된 보고서 | 생성 시간: ${currentDate}</p>
            <p>본 보고서는 교육 및 연구 목적으로만 사용해주세요.</p>
        </div>
    </div>
</body>
</html>
  `.trim();
}

/**
 * 영상 데이터를 CSV 파일로 저장하는 함수
 * @param videos - 저장할 영상 정보 배열
 * @param options - CSV 저장 옵션
 * @returns 저장된 파일의 전체 경로
 */
export async function saveToCSV(
  videos: VideoInfo[],
  options?: CsvOptions
): Promise<string> {
  // results 폴더가 없으면 생성
  const resultsDir = path.join(process.cwd(), "results");
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const fileName = options?.fileName || "youtube_videos.csv";
  const filePath = options?.filePath || resultsDir;
  const fullPath = path.join(filePath, fileName);

  // CSV writer 설정
  const csvWriter = createObjectCsvWriter({
    path: fullPath,
    header: [
      { id: "title", title: "제목" },
      { id: "channelName", title: "채널명" },
      { id: "viewCount", title: "조회수" },
      { id: "url", title: "URL" },
      { id: "thumbnail", title: "미리보기" },
      { id: "commentCount", title: "댓글수" },
      { id: "duration", title: "영상길이" },
      { id: "uploadDate", title: "업로드날짜" },
    ],
  });

  try {
    await csvWriter.writeRecords(videos);
    console.log(`✅ CSV 파일이 저장되었습니다: ${fullPath}`);
    return fullPath;
  } catch (error) {
    console.error("❌ CSV 파일 저장 중 오류가 발생했습니다:", error);
    throw error;
  }
}

/**
 * 크롤링 결과를 요약하여 출력하는 함수
 * @param result - 크롤링 결과 객체
 */
export function displaySummary(result: CrawlResult): void {
  const duration = result.endTime.getTime() - result.startTime.getTime();
  const durationSeconds = Math.round(duration / 1000);

  console.log("\n=== 크롤링 완료 요약 ===");
  console.log(`검색 키워드: ${result.searchTag}`);
  console.log(`수집된 영상 수: ${result.totalVideos}개`);
  console.log(`소요 시간: ${durationSeconds}초`);
  console.log(`시작 시간: ${result.startTime.toLocaleString("ko-KR")}`);
  console.log(`완료 시간: ${result.endTime.toLocaleString("ko-KR")}`);
  console.log("========================\n");
}

/**
 * 지연 시간을 추가하는 유틸리티 함수
 * @param ms - 지연할 밀리초
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 문자열에서 숫자만 추출하는 함수
 * @param text - 처리할 텍스트
 * @returns 추출된 숫자 문자열 (숫자가 없으면 '0')
 */
export function extractNumbers(text: string): string {
  const numbers = text.match(/[\d,]+/);
  return numbers ? numbers[0] : "0";
}

/**
 * URL이 유효한지 확인하는 함수
 * @param url - 확인할 URL
 * @returns URL 유효성 여부
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * 댓글 검색 설정을 사용자로부터 입력받는 함수
 * @returns 댓글 검색 설정 객체
 */
export async function getCommentSearchInput(): Promise<CommentSearchConfig> {
  console.log("\n=== 댓글 검색 설정 ===\n");

  // 영상 URL 입력받기
  let videoUrl: string;
  while (true) {
    videoUrl = await askQuestion("YouTube 영상 URL을 입력하세요: ");
    if (isValidUrl(videoUrl) && videoUrl.includes("youtube.com")) {
      break;
    }
    console.log("올바른 YouTube URL을 입력해주세요.");
  }

  // 검색 키워드 입력받기
  const keyword = await askQuestion("검색할 키워드를 입력하세요: ");

  // 가져올 댓글 수 입력받기 (선택사항)
  let count = 5;
  const countInput = await askQuestion(
    "가져올 댓글 수를 입력하세요 (기본값: 5): "
  );
  if (countInput.trim()) {
    const parsedCount = parseInt(countInput);
    if (!isNaN(parsedCount) && parsedCount > 0) {
      count = parsedCount;
    }
  }

  // 스크롤 횟수 입력받기 (선택사항)
  let scrollCount = 10;
  const scrollInput = await askQuestion(
    "스크롤 횟수를 입력하세요 (기본값: 10): "
  );
  if (scrollInput.trim()) {
    const parsedScroll = parseInt(scrollInput);
    if (!isNaN(parsedScroll) && parsedScroll > 0) {
      scrollCount = parsedScroll;
    }
  }

  return {
    videoUrl,
    keyword,
    count,
    scrollCount,
  };
}

/**
 * 댓글 작성 설정을 사용자로부터 입력받는 함수
 * @returns 댓글 작성 설정 객체
 */
export async function getCommentWriteInput(): Promise<CommentWriteConfig> {
  console.log("\n=== 댓글 작성 설정 ===\n");
  console.log("⚠️ 주의: 이 기능은 교육/테스트 목적으로만 사용하세요.");
  console.log("🚨 YouTube 정책을 준수하고 스팸 활동을 피하세요.\n");

  // 영상 URL 입력받기
  let videoUrl: string;
  while (true) {
    videoUrl = await askQuestion("YouTube 영상 URL을 입력하세요: ");
    if (isValidUrl(videoUrl) && videoUrl.includes("youtube.com")) {
      break;
    }
    console.log("올바른 YouTube URL을 입력해주세요.");
  }

  // 댓글 내용 입력받기
  const comment = await askQuestion("작성할 댓글 내용을 입력하세요: ");

  // 브라우저 창 표시 여부 확인
  const showBrowser = await askQuestion("브라우저 창을 보시겠습니까? (y/n): ");
  const headlessMode = !(
    showBrowser.toLowerCase() === "y" || showBrowser.toLowerCase() === "yes"
  );

  // 로그인 정보 입력받기
  const needLogin = await askQuestion("로그인이 필요합니까? (y/n): ");
  let loginInfo;

  if (needLogin.toLowerCase() === "y" || needLogin.toLowerCase() === "yes") {
    const email = await askQuestion("Google 이메일을 입력하세요: ");
    const password = await askQuestion("비밀번호를 입력하세요: ");
    loginInfo = { email, password };
  }

  return {
    videoUrl,
    comment,
    headlessMode,
    loginInfo,
  };
}

/**
 * YouTube API 댓글 작성 설정을 사용자로부터 입력받는 함수
 * @returns API 댓글 작성 설정 객체
 */
export async function getApiCommentWriteInput(): Promise<{
  videoId: string;
  comment: string;
}> {
  console.log("\n=== YouTube API 댓글 작성 ===\n");
  console.log("🔑 이 기능은 YouTube Data API v3을 사용합니다.");
  console.log("📋 Google Cloud Console에서 API 설정이 필요합니다.");
  console.log("⚠️ 안전하고 공식적인 방법으로 댓글을 작성합니다.\n");

  // 영상 URL 입력받기
  let videoUrl: string;
  while (true) {
    videoUrl = await askQuestion("YouTube 영상 URL을 입력하세요: ");
    if (isValidUrl(videoUrl) && videoUrl.includes("youtube.com")) {
      break;
    }
    console.log("올바른 YouTube URL을 입력해주세요.");
  }

  // URL에서 비디오 ID 추출
  const videoId = extractVideoId(videoUrl);
  if (!videoId) {
    throw new Error("YouTube 비디오 ID를 추출할 수 없습니다.");
  }

  // 댓글 내용 입력받기
  const comment = await askQuestion("작성할 댓글 내용을 입력하세요: ");

  console.log(`\n✅ 비디오 ID: ${videoId}`);

  return {
    videoId,
    comment,
  };
}

/**
 * 영상 플레이어 설정을 사용자로부터 입력받는 함수
 * @returns 영상 플레이어 설정 객체
 */
export async function getVideoPlayerInput(): Promise<{
  videoUrl: string;
  usePlayer: boolean;
  autoplay: boolean;
  muted: boolean;
  fullscreen: boolean;
}> {
  console.log("\n=== YouTube 영상 플레이어 ===\n");
  console.log("🎬 선택한 영상을 재생합니다.");
  console.log("⚡ 두 가지 방법을 선택할 수 있습니다:");
  console.log("   1. 🌐 기본 브라우저에서 열기 (간단함)");
  console.log("   2. 🎭 전용 플레이어 창 열기 (고급 옵션)\n");

  // 영상 URL 입력받기
  let videoUrl: string;
  while (true) {
    videoUrl = await askQuestion("YouTube 영상 URL을 입력하세요: ");
    if (
      isValidUrl(videoUrl) &&
      (videoUrl.includes("youtube.com") || videoUrl.includes("youtu.be"))
    ) {
      break;
    }
    console.log("올바른 YouTube URL을 입력해주세요.");
  }

  // 플레이어 방식 선택
  const playerType = await askQuestion(
    "플레이어 방식을 선택하세요 (1: 기본브라우저 / 2: 전용플레이어): "
  );
  const usePlayer = playerType === "2";

  let autoplay = false;
  let muted = false;
  let fullscreen = false;

  if (usePlayer) {
    console.log("\n🎛️ 플레이어 옵션 설정:");

    const autoplayChoice = await askQuestion("자동 재생하시겠습니까? (y/n): ");
    autoplay =
      autoplayChoice.toLowerCase() === "y" ||
      autoplayChoice.toLowerCase() === "yes";

    const mutedChoice = await askQuestion("음소거로 시작하시겠습니까? (y/n): ");
    muted =
      mutedChoice.toLowerCase() === "y" || mutedChoice.toLowerCase() === "yes";

    const fullscreenChoice = await askQuestion(
      "전체화면으로 시작하시겠습니까? (y/n): "
    );
    fullscreen =
      fullscreenChoice.toLowerCase() === "y" ||
      fullscreenChoice.toLowerCase() === "yes";
  }

  return {
    videoUrl,
    usePlayer,
    autoplay,
    muted,
    fullscreen,
  };
}

/**
 * YouTube URL에서 비디오 ID를 추출합니다.
 * @param url - YouTube URL
 * @returns 비디오 ID 또는 null
 */
export function extractVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/)([^&\n?#]+)/,
    /youtube\.com\/watch\?.*v=([^&\n?#]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return match[1];
    }
  }

  return null;
}

/**
 * 댓글 검색 결과를 콘솔에 보기 좋게 출력하는 함수
 * @param result - 댓글 크롤링 결과
 */
export function displayCommentResults(result: CommentCrawlResult): void {
  console.log(
    `\n=== '${result.keyword}' 키워드 댓글 검색 결과 (총 ${result.totalComments}개) ===\n`
  );

  result.comments.forEach((comment, index) => {
    console.log(`${index + 1}. 👤 ${comment.authorName}`);
    console.log(`   💬 ${comment.content}`);
    console.log(`   👍 좋아요: ${comment.likeCount}`);
    if (comment.publishTime) {
      console.log(`   📅 작성시간: ${comment.publishTime}`);
    }
    console.log(""); // 빈 줄 추가
  });

  console.log(`🎯 영상 URL: ${result.videoUrl}`);
  console.log(`⏰ 검색 시간: ${result.crawlTime.toLocaleString("ko-KR")}\n`);
}

/**
 * 댓글 데이터를 CSV 파일로 저장하는 함수
 * @param result - 댓글 크롤링 결과
 * @param options - CSV 저장 옵션
 * @returns 저장된 파일의 전체 경로
 */
export async function saveCommentsToCSV(
  result: CommentCrawlResult,
  options?: CsvOptions
): Promise<string> {
  // results 폴더가 없으면 생성
  const resultsDir = path.join(process.cwd(), "results");
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);

  const fileName =
    options?.fileName || `comments_${result.keyword}_${timestamp}.csv`;
  const filePath = options?.filePath || resultsDir;
  const fullPath = path.join(filePath, fileName);

  // CSV writer 설정
  const csvWriter = createObjectCsvWriter({
    path: fullPath,
    header: [
      { id: "authorName", title: "작성자" },
      { id: "content", title: "댓글내용" },
      { id: "likeCount", title: "좋아요수" },
      { id: "publishTime", title: "작성시간" },
    ],
  });

  try {
    await csvWriter.writeRecords(result.comments);
    console.log(`✅ 댓글 CSV 파일이 저장되었습니다: ${fullPath}`);
    return fullPath;
  } catch (error) {
    console.error("❌ 댓글 CSV 파일 저장 중 오류가 발생했습니다:", error);
    throw error;
  }
}

/**
 * 댓글 데이터를 HTML 보고서로 저장하는 함수
 * @param result - 댓글 크롤링 결과
 * @param options - HTML 저장 옵션
 * @returns 저장된 파일의 전체 경로
 */
export async function saveCommentsToHTML(
  result: CommentCrawlResult,
  options?: CsvOptions
): Promise<string> {
  // results 폴더가 없으면 생성
  const resultsDir = path.join(process.cwd(), "results");
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);

  const fileName =
    options?.fileName || `comments_${result.keyword}_${timestamp}.html`;
  const filePath = options?.filePath || resultsDir;
  const fullPath = path.join(filePath, fileName);

  const htmlContent = generateCommentHTMLReport(result);

  try {
    require("fs").writeFileSync(fullPath, htmlContent, "utf8");
    console.log(`✅ 댓글 HTML 보고서가 저장되었습니다: ${fullPath}`);
    return fullPath;
  } catch (error) {
    console.error("❌ 댓글 HTML 파일 저장 중 오류가 발생했습니다:", error);
    throw error;
  }
}

/**
 * 댓글 HTML 보고서 내용을 생성하는 함수
 * @param result - 댓글 크롤링 결과
 * @returns HTML 문자열
 */
function generateCommentHTMLReport(result: CommentCrawlResult): string {
  const currentDate = new Date().toLocaleString("ko-KR");

  return `
<!DOCTYPE html>
<html lang="ko">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>댓글 검색 보고서 - ${result.keyword}</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #ffeaa7 0%, #fdcb6e 100%);
            min-height: 100vh;
            padding: 20px;
        }
        
        .container {
            max-width: 800px;
            margin: 0 auto;
            background: white;
            border-radius: 20px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.1);
            overflow: hidden;
        }
        
        .header {
            background: linear-gradient(135deg, #f39c12 0%, #e67e22 100%);
            color: white;
            padding: 40px;
            text-align: center;
        }
        
        .header h1 {
            font-size: 2.2rem;
            margin-bottom: 10px;
            font-weight: 700;
        }
        
        .header p {
            font-size: 1.1rem;
            opacity: 0.9;
        }
        
        .stats {
            display: flex;
            justify-content: space-around;
            padding: 30px;
            background: #f8f9fa;
            border-bottom: 1px solid #e9ecef;
        }
        
        .stat-item {
            text-align: center;
        }
        
        .stat-number {
            font-size: 1.8rem;
            font-weight: bold;
            color: #e67e22;
            display: block;
        }
        
        .stat-label {
            color: #6c757d;
            margin-top: 5px;
            font-size: 0.9rem;
        }
        
        .comments-list {
            padding: 30px;
        }
        
        .comment-card {
            border: 1px solid #e9ecef;
            border-radius: 15px;
            padding: 20px;
            margin-bottom: 20px;
            background: #fafbfc;
            transition: all 0.3s ease;
        }
        
        .comment-card:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 25px rgba(0,0,0,0.1);
        }
        
        .comment-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 15px;
        }
        
        .author-name {
            font-weight: 600;
            color: #333;
            font-size: 1rem;
        }
        
        .comment-meta {
            display: flex;
            align-items: center;
            gap: 15px;
            color: #666;
            font-size: 0.85rem;
        }
        
        .like-count {
            display: flex;
            align-items: center;
            gap: 5px;
        }
        
        .comment-content {
            color: #444;
            line-height: 1.6;
            font-size: 0.95rem;
            padding: 10px;
            background: white;
            border-radius: 8px;
            border-left: 3px solid #f39c12;
        }
        
        .video-info {
            background: #f8f9fa;
            padding: 20px;
            border-top: 1px solid #e9ecef;
            text-align: center;
        }
        
        .video-link {
            color: #e67e22;
            text-decoration: none;
            font-weight: 500;
            word-break: break-all;
        }
        
        .video-link:hover {
            text-decoration: underline;
        }
        
        .footer {
            text-align: center;
            padding: 20px;
            color: #6c757d;
            font-size: 0.85rem;
            background: #f8f9fa;
            border-top: 1px solid #e9ecef;
        }
        
        @media (max-width: 768px) {
            .header h1 {
                font-size: 1.8rem;
            }
            
            .stats {
                flex-direction: column;
                gap: 15px;
            }
            
            .comment-header {
                flex-direction: column;
                align-items: flex-start;
                gap: 10px;
            }
            
            .comments-list {
                padding: 20px;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>💬 댓글 검색 보고서</h1>
            <p>"${result.keyword}" 키워드 검색 결과</p>
        </div>
        
        <div class="stats">
            <div class="stat-item">
                <span class="stat-number">${result.totalComments}</span>
                <div class="stat-label">검색된 댓글 수</div>
            </div>
            <div class="stat-item">
                <span class="stat-number">${result.keyword}</span>
                <div class="stat-label">검색 키워드</div>
            </div>
            <div class="stat-item">
                <span class="stat-number">${currentDate}</span>
                <div class="stat-label">검색 시간</div>
            </div>
        </div>
        
        <div class="comments-list">
            ${result.comments
              .map(
                (comment, index) => `
                <div class="comment-card">
                    <div class="comment-header">
                        <div class="author-name">👤 ${comment.authorName}</div>
                        <div class="comment-meta">
                            <div class="like-count">
                                <span>👍</span>
                                <span>${comment.likeCount}</span>
                            </div>
                            ${
                              comment.publishTime
                                ? `<span>📅 ${comment.publishTime}</span>`
                                : ""
                            }
                        </div>
                    </div>
                    <div class="comment-content">${comment.content}</div>
                </div>
            `
              )
              .join("")}
        </div>
        
        <div class="video-info">
            <p><strong>🎥 영상 URL:</strong></p>
            <a href="${result.videoUrl}" target="_blank" class="video-link">
                ${result.videoUrl}
            </a>
        </div>
        
        <div class="footer">
            <p>🤖 유튜브 댓글 크롤러로 생성된 보고서 | 생성 시간: ${currentDate}</p>
            <p>본 보고서는 교육 및 연구 목적으로만 사용해주세요.</p>
        </div>
    </div>
</body>
</html>
  `.trim();
}
