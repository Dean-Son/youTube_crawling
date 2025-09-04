import puppeteer, { Browser, Page } from "puppeteer";
import { VideoPlayerConfig } from "../common/types";
import { delay } from "../common/utils";
const open = require("open");

/**
 * YouTube 영상 플레이어 클래스
 */
export class YouTubeVideoPlayer {
  private browser: Browser | null = null;
  private page: Page | null = null;

  /**
   * 영상 플레이어를 초기화합니다.
   */
  async initialize(): Promise<void> {
    console.log("🎬 영상 플레이어를 초기화하는 중...");

    try {
      console.log("🔍 Chrome 브라우저로 실행을 시도합니다...");
      this.browser = await puppeteer.launch({
        headless: false, // 영상 시청을 위해 항상 브라우저 창 표시
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-blink-features=AutomationControlled",
          "--disable-web-security",
          "--allow-running-insecure-content",
          "--disable-features=TranslateUI",
          "--disable-ipc-flooding-protection",
          "--user-data-dir=/tmp/chrome_dev_sess",
          "--disable-extensions",
          "--no-first-run",
          "--no-default-browser-check",
          "--autoplay-policy=no-user-gesture-required", // 자동 재생 허용
        ],
        timeout: 60000,
        ignoreHTTPSErrors: true,
        defaultViewport: null,
      });
      console.log("✅ Chrome 브라우저로 실행 성공!");
    } catch (error) {
      console.log("⚠️ Chrome 경로로 실행 실패, 기본 설정으로 재시도...");

      this.browser = await puppeteer.launch({
        headless: false,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-blink-features=AutomationControlled",
          "--autoplay-policy=no-user-gesture-required",
        ],
        timeout: 30000,
      });
      console.log("⚠️ 기본 브라우저로 실행됨");
    }

    this.page = await this.browser.newPage();

    // User-Agent 설정 (실제 Chrome과 동일하게)
    await this.page.setUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );

    // 자동화 감지 방지
    await this.page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "webdriver", {
        get: () => undefined,
        configurable: true,
      });

      (window as any).chrome = {
        runtime: {},
        loadTimes: function () {},
        csi: function () {},
      };
    });

    // 뷰포트 설정 (영상 시청에 적합한 크기)
    await this.page.setViewport({ width: 1920, height: 1080 });

    console.log("✅ 영상 플레이어 초기화 완료");
  }

  /**
   * YouTube 영상을 플레이합니다.
   */
  async playVideo(config: VideoPlayerConfig): Promise<void> {
    if (!this.page) {
      throw new Error("플레이어가 초기화되지 않았습니다.");
    }

    console.log("🎥 YouTube 영상을 로딩하는 중...");

    // URL이 완전한 YouTube URL이 아닌 경우 변환
    let videoUrl = config.videoUrl;
    if (!videoUrl.includes("youtube.com") && !videoUrl.includes("youtu.be")) {
      // 영상 ID만 제공된 경우
      videoUrl = `https://www.youtube.com/watch?v=${config.videoUrl}`;
    }

    // 옵션에 따라 URL 파라미터 추가
    const urlParams = new URLSearchParams();

    if (config.autoplay) {
      urlParams.append("autoplay", "1");
    }

    if (config.muted) {
      urlParams.append("mute", "1");
    }

    // URL에 파라미터 추가
    if (urlParams.toString()) {
      const separator = videoUrl.includes("?") ? "&" : "?";
      videoUrl += separator + urlParams.toString();
    }

    try {
      // YouTube 페이지로 이동
      await this.page.goto(videoUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });

      console.log("✅ YouTube 영상 페이지 로딩 완료");

      // 페이지가 완전히 로드될 때까지 대기
      await delay(3000);

      // 쿠키 동의 처리
      await this.handleCookieConsent();

      // 영상이 자동 재생되도록 클릭
      if (config.autoplay) {
        try {
          await this.page.click("button.ytp-large-play-button");
          console.log("▶️ 영상 자동 재생 시작");
        } catch (error) {
          console.log(
            "ℹ️ 자동 재생 버튼을 찾을 수 없음 (이미 재생 중일 수 있음)"
          );
        }
      }

      // 전체화면 옵션
      if (config.fullscreen) {
        try {
          await delay(2000);
          await this.page.click("button.ytp-fullscreen-button");
          console.log("🖥️ 전체화면으로 전환됨");
        } catch (error) {
          console.log("⚠️ 전체화면 버튼을 찾을 수 없음");
        }
      }

      console.log("🎉 영상 플레이어가 준비되었습니다!");
      console.log("🎬 브라우저에서 영상을 시청하세요.");
      console.log("📝 플레이어를 종료하려면 콘솔에서 Ctrl+C를 누르세요.");

      // 사용자가 종료할 때까지 대기
      await new Promise<void>((resolve) => {
        const rl = require("readline").createInterface({
          input: process.stdin,
          output: process.stdout,
        });
        rl.question("\n⏸️ 플레이어를 종료하려면 Enter를 눌러주세요...", () => {
          rl.close();
          resolve();
        });
      });
    } catch (error) {
      console.error(
        "❌ 영상 로딩 중 오류:",
        error instanceof Error ? error.message : error
      );
      throw error;
    }
  }

  /**
   * 쿠키 동의 팝업을 처리합니다.
   */
  private async handleCookieConsent(): Promise<void> {
    if (!this.page) return;

    try {
      // 쿠키 동의 버튼 찾기
      const cookieSelectors = [
        'button[aria-label*="모두 허용"]',
        'button[aria-label*="Accept all"]',
        'button[aria-label*="동의"]',
        'button[aria-label*="Accept"]',
        ".eom-buttons button:first-child",
        'tp-yt-paper-button[aria-label*="Accept"]',
      ];

      for (const selector of cookieSelectors) {
        try {
          const element = await this.page.$(selector);
          if (element) {
            console.log("🍪 쿠키 동의 처리 중...");
            await element.click();
            await delay(1000);
            console.log("✅ 쿠키 동의 완료");
            return;
          }
        } catch (error) {
          continue;
        }
      }
    } catch (error) {
      console.log("⚠️ 쿠키 동의 처리 중 오류 (무시하고 계속)");
    }
  }

  /**
   * 기본 브라우저에서 YouTube 영상을 엽니다. (가장 간단한 방법)
   */
  static async openInBrowser(videoUrl: string): Promise<void> {
    console.log("🌐 기본 브라우저에서 YouTube 영상을 여는 중...");

    try {
      const open = require("open");
      await open(videoUrl);
      console.log("✅ 기본 브라우저에서 영상이 열렸습니다!");
      console.log("🎬 브라우저에서 영상을 시청하세요.");
    } catch (error) {
      console.error(
        "❌ 브라우저에서 영상 열기 실패:",
        error instanceof Error ? error.message : error
      );
      console.log("🔗 다음 URL을 수동으로 복사하여 브라우저에서 열어주세요:");
      console.log(videoUrl);
    }
  }

  /**
   * 플레이어를 종료합니다.
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      console.log("🔒 영상 플레이어를 종료했습니다.");
    }
  }
}
