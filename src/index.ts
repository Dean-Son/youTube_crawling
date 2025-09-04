#!/usr/bin/env node

import { YouTubeCommentCrawler } from "./commentCrawler";
import { YouTubeCrawler } from "./crawler";
import { CommentCrawlResult, CrawlResult } from "./types";
import {
  askQuestion,
  displayCommentResults,
  displayResults,
  displaySummary,
  getApiCommentWriteInput,
  getCommentSearchInput,
  getCommentWriteInput,
  getUserInput,
  getVideoPlayerInput,
  saveCommentsToCSV,
  saveCommentsToHTML,
  saveToCSV,
  saveToHTML,
} from "./utils";
import { YouTubeVideoPlayer } from "./videoPlayer";
import { YouTubeApiService } from "./youtubeApi";

/**
 * 메인 애플리케이션 클래스
 * 유튜브 크롤링 애플리케이션의 전체 실행 흐름을 관리합니다.
 */
class YouTubeCrawlerApp {
  private crawler: YouTubeCrawler;
  private commentCrawler: YouTubeCommentCrawler;
  private apiService: YouTubeApiService;
  private videoPlayer: YouTubeVideoPlayer;

  constructor() {
    this.crawler = new YouTubeCrawler();
    this.commentCrawler = new YouTubeCommentCrawler();
    this.apiService = new YouTubeApiService();
    this.videoPlayer = new YouTubeVideoPlayer();
  }

  /**
   * 애플리케이션을 실행합니다.
   */
  async run(): Promise<void> {
    console.log("🎬 유튜브 크롤러 & 댓글 도구를 시작합니다!\n");

    try {
      // 사용자가 어떤 기능을 사용할지 선택
      const mode = await this.selectMode();

      switch (mode) {
        case "1":
          await this.runVideoCrawler();
          break;
        case "2":
          await this.runCommentSearch();
          break;
        case "3":
          await this.runCommentWriter();
          break;
        case "4":
          await this.runApiCommentWriter();
          break;
        case "5":
          await this.runVideoPlayer();
          break;
        default:
          console.log("올바른 옵션을 선택해주세요 (1-5).");
          return;
      }

      console.log("🎉 모든 작업이 완료되었습니다!");
    } catch (error) {
      console.error("❌ 애플리케이션 실행 중 오류가 발생했습니다:", error);
      process.exit(1);
    } finally {
      // 브라우저 정리
      await this.cleanup();
    }
  }

  /**
   * 사용자가 사용할 기능을 선택하도록 합니다.
   * @returns 선택된 모드
   */
  private async selectMode(): Promise<string> {
    console.log("=== 기능 선택 ===\n");
    console.log("1. 🎥 영상 크롤링 - 키워드로 영상 목록 수집");
    console.log("2. 💬 댓글 검색 - 특정 단어 포함 댓글 찾기");
    console.log("3. ✍️ 댓글 작성 (Puppeteer) - 브라우저 자동화");
    console.log("4. 🔑 댓글 작성 (API) - YouTube Data API 사용");
    console.log("5. 🎬 영상 플레이어 - 선택한 영상만 재생");
    console.log("");

    const mode = await askQuestion("사용할 기능을 선택하세요 (1/2/3/4/5): ");
    return mode.trim();
  }

  /**
   * 영상 크롤링 기능을 실행합니다.
   */
  private async runVideoCrawler(): Promise<void> {
    console.log("\n🎥 영상 크롤링 모드를 시작합니다!");

    // 1. 사용자 입력 받기
    const config = await getUserInput();
    console.log("\n📋 설정 정보:");
    console.log(`   검색 태그: "${config.searchTag}"`);
    console.log(`   스크롤 횟수: ${config.scrollCount}회`);
    console.log("");

    // 2. 사용자 확인
    const proceed = await askQuestion("크롤링을 시작하시겠습니까? (y/n): ");
    if (proceed.toLowerCase() !== "y" && proceed.toLowerCase() !== "yes") {
      console.log("크롤링이 취소되었습니다.");
      return;
    }

    // 3. 브라우저 초기화
    await this.crawler.initialize(true);

    // 4. 크롤링 실행
    const result: CrawlResult = await this.crawler.crawlVideos(config);

    // 5. 결과 확인
    if (result.videos.length === 0) {
      console.log("⚠️ 검색 결과가 없습니다. 다른 키워드로 시도해보세요.");
      return;
    }

    // 6. 결과 표시
    displayResults(result.videos, result.searchTag);
    displaySummary(result);

    // 7. 파일 저장 여부 확인
    const saveConfirm = await askQuestion(
      "결과를 파일로 저장하시겠습니까? (y/n): "
    );
    if (
      saveConfirm.toLowerCase() === "y" ||
      saveConfirm.toLowerCase() === "yes"
    ) {
      await this.saveVideoResults(result);
    }
  }

  /**
   * 댓글 검색 기능을 실행합니다.
   */
  private async runCommentSearch(): Promise<void> {
    console.log("\n💬 댓글 검색 모드를 시작합니다!");

    // 1. 사용자 입력 받기
    const config = await getCommentSearchInput();
    console.log("\n📋 설정 정보:");
    console.log(`   영상 URL: ${config.videoUrl}`);
    console.log(`   검색 키워드: "${config.keyword}"`);
    console.log(`   목표 댓글 수: ${config.count}개`);
    console.log(`   스크롤 횟수: ${config.scrollCount}회`);
    console.log("");

    // 2. 사용자 확인
    const proceed = await askQuestion("댓글 검색을 시작하시겠습니까? (y/n): ");
    if (proceed.toLowerCase() !== "y" && proceed.toLowerCase() !== "yes") {
      console.log("댓글 검색이 취소되었습니다.");
      return;
    }

    // 3. 브라우저 초기화
    await this.commentCrawler.initialize(true);

    // 4. 댓글 검색 실행
    const result: CommentCrawlResult = await this.commentCrawler.searchComments(
      config
    );

    // 5. 결과 확인
    if (result.totalComments === 0) {
      console.log("⚠️ 해당 키워드를 포함한 댓글을 찾을 수 없습니다.");
      return;
    }

    // 6. 결과 표시
    displayCommentResults(result);

    // 7. 파일 저장 여부 확인
    const saveConfirm = await askQuestion(
      "결과를 파일로 저장하시겠습니까? (y/n): "
    );
    if (
      saveConfirm.toLowerCase() === "y" ||
      saveConfirm.toLowerCase() === "yes"
    ) {
      await this.saveCommentResults(result);
    }
  }

  /**
   * 댓글 작성 기능을 실행합니다.
   */
  private async runCommentWriter(): Promise<void> {
    console.log("\n✍️ 댓글 작성 모드를 시작합니다!");

    // 1. 사용자 입력 받기
    const config = await getCommentWriteInput();

    // 2. 사용자 확인
    const proceed = await askQuestion("댓글을 작성하시겠습니까? (y/n): ");
    if (proceed.toLowerCase() !== "y" && proceed.toLowerCase() !== "yes") {
      console.log("댓글 작성이 취소되었습니다.");
      return;
    }

    // 3. 브라우저 초기화 (사용자 설정에 따라)
    const headlessMode = config.headlessMode ?? true; // 기본값은 headless 모드
    if (!headlessMode) {
      console.log("🌐 브라우저 창을 열어서 진행합니다...");
    } else {
      console.log("🤖 백그라운드에서 댓글을 작성합니다...");
    }
    await this.commentCrawler.initialize(headlessMode);

    // 4. 댓글 작성 실행
    const success = await this.commentCrawler.writeComment(config);

    if (success) {
      console.log("✅ 댓글이 성공적으로 작성되었습니다!");
    } else {
      console.log("❌ 댓글 작성에 실패했습니다.");
    }
  }

  /**
   * YouTube API를 사용한 댓글 작성 기능을 실행합니다.
   */
  private async runApiCommentWriter(): Promise<void> {
    console.log("\n🔑 YouTube API 댓글 작성 모드를 시작합니다!");
    console.log("📋 이 기능은 Google의 공식 YouTube Data API를 사용합니다.");
    console.log("🔒 안전하고 정책에 맞는 방법으로 댓글을 작성합니다.\n");

    try {
      // 1. API 댓글 작성 설정 입력받기
      const config = await getApiCommentWriteInput();

      // 2. 실행 확인
      console.log("\n📋 설정 확인:");
      console.log(`   🎥 비디오 ID: ${config.videoId}`);
      console.log(`   💬 댓글: ${config.comment}`);

      const proceed = await askQuestion("댓글을 작성하시겠습니까? (y/n): ");
      if (proceed.toLowerCase() !== "y" && proceed.toLowerCase() !== "yes") {
        console.log("댓글 작성이 취소되었습니다.");
        return;
      }

      // 3. YouTube API 서비스 초기화
      await this.apiService.initialize();

      // 4. OAuth 인증 수행
      await this.apiService.authenticate();

      // 5. 댓글 작성 실행
      const success = await this.apiService.writeComment({
        videoId: config.videoId,
        comment: config.comment,
      });

      if (success) {
        console.log("🎉 YouTube API를 통해 댓글이 성공적으로 작성되었습니다!");
      } else {
        console.log("❌ YouTube API 댓글 작성에 실패했습니다.");
      }
    } catch (error) {
      console.error(
        "❌ API 댓글 작성 중 오류:",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * 영상 플레이어 기능을 실행합니다.
   */
  private async runVideoPlayer(): Promise<void> {
    console.log("\n🎬 YouTube 영상 플레이어 모드를 시작합니다!");
    console.log("🎥 선택한 영상을 재생할 수 있습니다.\n");

    try {
      // 1. 플레이어 설정 입력받기
      const config = await getVideoPlayerInput();

      // 2. 설정 확인
      console.log("\n📋 플레이어 설정:");
      console.log(`   🎥 영상 URL: ${config.videoUrl}`);
      console.log(
        `   🎭 플레이어 방식: ${
          config.usePlayer ? "전용 플레이어" : "기본 브라우저"
        }`
      );

      if (config.usePlayer) {
        console.log(`   ▶️ 자동 재생: ${config.autoplay ? "예" : "아니오"}`);
        console.log(`   🔇 음소거: ${config.muted ? "예" : "아니오"}`);
        console.log(`   🖥️ 전체화면: ${config.fullscreen ? "예" : "아니오"}`);
      }

      const proceed = await askQuestion("\n영상을 재생하시겠습니까? (y/n): ");
      if (proceed.toLowerCase() !== "y" && proceed.toLowerCase() !== "yes") {
        console.log("영상 재생이 취소되었습니다.");
        return;
      }

      // 3. 플레이어 실행
      if (config.usePlayer) {
        // 전용 플레이어 사용
        await this.videoPlayer.initialize();
        await this.videoPlayer.playVideo({
          videoUrl: config.videoUrl,
          autoplay: config.autoplay,
          muted: config.muted,
          fullscreen: config.fullscreen,
        });
      } else {
        // 기본 브라우저에서 열기
        await YouTubeVideoPlayer.openInBrowser(config.videoUrl);
      }

      console.log("🎉 영상 플레이어가 완료되었습니다!");
    } catch (error) {
      console.error(
        "❌ 영상 플레이어 실행 중 오류:",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * 영상 크롤링 결과를 CSV와 HTML 파일로 저장합니다.
   * @param result - 크롤링 결과
   */
  private async saveVideoResults(result: CrawlResult): Promise<void> {
    try {
      // 파일명에 검색 태그와 타임스탬프 포함
      const timestamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .slice(0, -5);

      const baseFileName = `youtube_${result.searchTag.replace(
        /[^a-zA-Z0-9가-힣]/g,
        "_"
      )}_${timestamp}`;

      // CSV 저장
      const csvFileName = `${baseFileName}.csv`;
      const csvPath = await saveToCSV(result.videos, {
        fileName: csvFileName,
        filePath: process.cwd(),
      });

      // HTML 보고서 저장
      const htmlFileName = `${baseFileName}.html`;
      const htmlPath = await saveToHTML(result.videos, result.searchTag, {
        fileName: htmlFileName,
        filePath: process.cwd(),
      });

      console.log("\n📁 저장된 파일들:");
      console.log(`   CSV: ${csvPath}`);
      console.log(`   HTML: ${htmlPath}`);
      console.log(`\n💡 HTML 파일을 브라우저에서 열어 보세요!`);
    } catch (error) {
      console.error("❌ 파일 저장 중 오류가 발생했습니다:", error);
    }
  }

  /**
   * 댓글 검색 결과를 CSV와 HTML 파일로 저장합니다.
   * @param result - 댓글 크롤링 결과
   */
  private async saveCommentResults(result: CommentCrawlResult): Promise<void> {
    try {
      // 파일명에 키워드와 타임스탬프 포함
      const timestamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .slice(0, -5);

      const baseFileName = `comments_${result.keyword.replace(
        /[^a-zA-Z0-9가-힣]/g,
        "_"
      )}_${timestamp}`;

      // CSV 저장
      const csvFileName = `${baseFileName}.csv`;
      const csvPath = await saveCommentsToCSV(result, {
        fileName: csvFileName,
        filePath: process.cwd(),
      });

      // HTML 보고서 저장
      const htmlFileName = `${baseFileName}.html`;
      const htmlPath = await saveCommentsToHTML(result, {
        fileName: htmlFileName,
        filePath: process.cwd(),
      });

      console.log("\n📁 저장된 파일들:");
      console.log(`   CSV: ${csvPath}`);
      console.log(`   HTML: ${htmlPath}`);
      console.log(`\n💡 HTML 파일을 브라우저에서 열어 보세요!`);
    } catch (error) {
      console.error("❌ 댓글 파일 저장 중 오류가 발생했습니다:", error);
    }
  }

  /**
   * 리소스 정리 작업을 수행합니다.
   */
  public async cleanup(): Promise<void> {
    try {
      await this.crawler.close();
      await this.commentCrawler.close();
      await this.apiService.cleanup();
      await this.videoPlayer.close();
    } catch (error) {
      console.error("정리 작업 중 오류:", error);
    }
  }
}

/**
 * 프로세스 종료 시 정리 작업을 수행합니다.
 */
function setupGracefulShutdown(app: YouTubeCrawlerApp): void {
  const handleShutdown = async (signal: string) => {
    console.log(`\n받은 신호: ${signal}. 정리 작업을 수행합니다...`);
    await app.cleanup();
    process.exit(0);
  };

  // 다양한 종료 신호에 대해 정리 작업 등록
  process.on("SIGINT", () => handleShutdown("SIGINT"));
  process.on("SIGTERM", () => handleShutdown("SIGTERM"));
  process.on("SIGQUIT", () => handleShutdown("SIGQUIT"));
}

/**
 * 애플리케이션 진입점
 */
async function main(): Promise<void> {
  const app = new YouTubeCrawlerApp();

  // Graceful shutdown 설정
  setupGracefulShutdown(app);

  // 애플리케이션 실행
  await app.run();
}

// 스크립트가 직접 실행될 때만 main 함수 호출
if (require.main === module) {
  main().catch((error) => {
    console.error("치명적 오류:", error);
    process.exit(1);
  });
}
