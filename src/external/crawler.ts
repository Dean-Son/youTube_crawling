import puppeteer, { Browser, Page } from "puppeteer";
import { CrawlConfig, CrawlResult, VideoInfo } from "../common/types";
import { delay } from "../common/utils";

/**
 * 유튜브 크롤러 클래스
 * Puppeteer를 사용하여 유튜브에서 영상 정보를 추출합니다.
 */
export class YouTubeCrawler {
  private browser: Browser | null = null;
  private page: Page | null = null;

  /**
   * 브라우저를 초기화하고 새 페이지를 생성합니다.
   * @param headless - headless 모드 사용 여부 (기본값: false - 브라우저 표시)
   */
  async initialize(headless: boolean = true): Promise<void> {
    console.log("🚀 브라우저를 초기화하는 중...");

    try {
      console.log("🔍 Chrome 브라우저로 실행을 시도합니다...");
      this.browser = await puppeteer.launch({
        headless: headless ? "new" : false,
        executablePath:
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-blink-features=AutomationControlled", // 자동화 감지 방지
          "--disable-web-security",
          "--allow-running-insecure-content",
          "--disable-features=TranslateUI",
          "--disable-ipc-flooding-protection",
          "--user-data-dir=/tmp/chrome_dev_sess", // 임시 프로필
          "--disable-extensions",
          "--disable-plugins",
          "--no-first-run",
          "--no-default-browser-check",
        ],
        timeout: 60000,
        ignoreHTTPSErrors: true,
        defaultViewport: null,
      });
      console.log("✅ Chrome 브라우저로 실행 성공!");
    } catch (error) {
      console.log("⚠️ Chrome 경로로 실행 실패, 기본 설정으로 재시도...");

      this.browser = await puppeteer.launch({
        headless: headless ? "new" : false,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-blink-features=AutomationControlled", // 자동화 감지 방지
        ],
        timeout: 30000,
      });
      console.log("⚠️ 기본 브라우저로 실행됨 (YouTube 호환성 제한적)");
    }

    this.page = await this.browser.newPage();

    // User-Agent 설정 (실제 Chrome과 동일하게)
    await this.page.setUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    );

    // 자동화 감지 방지를 위한 고급 설정
    await this.page.evaluateOnNewDocument(() => {
      // navigator.webdriver 속성 완전히 제거
      Object.defineProperty(navigator, "webdriver", {
        get: () => undefined,
        configurable: true,
      });

      // Chrome 객체 추가 (실제 Chrome 환경 모방)
      (window as any).chrome = {
        runtime: {},
        loadTimes: function () {},
        csi: function () {},
      };

      // Permissions API 모킹
      try {
        const originalQuery = window.navigator.permissions.query;
        (window.navigator.permissions as any).query = (parameters: any) => {
          if (parameters.name === "notifications") {
            return Promise.resolve({ state: Notification.permission } as any);
          }
          return originalQuery.call(window.navigator.permissions, parameters);
        };
      } catch (e) {
        // Permissions API가 없는 경우 무시
      }

      // Plugin array 모킹
      Object.defineProperty(navigator, "plugins", {
        get: () => [1, 2, 3, 4, 5],
      });

      // Language 설정
      Object.defineProperty(navigator, "languages", {
        get: () => ["ko-KR", "ko", "en-US", "en"],
      });
    });

    // 추가 헤더 설정
    await this.page.setExtraHTTPHeaders({
      "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
      "Accept-Encoding": "gzip, deflate, br",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Upgrade-Insecure-Requests": "1",
    });

    // 뷰포트 설정
    await this.page.setViewport({ width: 1920, height: 1080 });

    console.log("✅ 브라우저 초기화 완료");
  }

  /**
   * 유튜브에서 검색을 수행하고 영상 데이터를 크롤링합니다.
   * @param config - 크롤링 설정
   * @returns 크롤링 결과
   */
  async crawlVideos(config: CrawlConfig): Promise<CrawlResult> {
    if (!this.page) {
      throw new Error(
        "브라우저가 초기화되지 않았습니다. initialize() 메서드를 먼저 호출하세요."
      );
    }

    const startTime = new Date();
    console.log(`🔍 "${config.searchTag}" 검색을 시작합니다...`);

    try {
      // 유튜브 검색 페이지로 이동
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
        config.searchTag
      )}`;
      console.log(`📄 페이지 로딩 중: ${searchUrl}`);

      await this.page.goto(searchUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });

      // 페이지 로딩 대기
      await delay(config.pageLoadDelay || 3000);

      // 쿠키 동의 팝업이 있다면 닫기
      await this.handleCookieConsent();

      // 스크롤링 수행
      await this.performScrolling(config);

      // 영상 데이터 추출
      const videos = await this.extractVideoData();

      const endTime = new Date();
      console.log(
        `✅ 크롤링 완료! 총 ${videos.length}개의 영상을 수집했습니다.`
      );

      return {
        totalVideos: videos.length,
        videos,
        startTime,
        endTime,
        searchTag: config.searchTag,
      };
    } catch (error) {
      console.error("❌ 크롤링 중 오류가 발생했습니다:", error);
      throw error;
    }
  }

  /**
   * 쿠키 동의 팝업을 처리합니다.
   */
  private async handleCookieConsent(): Promise<void> {
    if (!this.page) return;

    try {
      // 쿠키 동의 버튼이 있는지 확인하고 클릭
      const cookieButtons = [
        'button[aria-label*="Accept"]',
        'button[aria-label*="동의"]',
        '[aria-label*="Accept all"]',
        '[aria-label*="모두 수락"]',
      ];

      for (const selector of cookieButtons) {
        try {
          await this.page.waitForSelector(selector, { timeout: 2000 });
          await this.page.click(selector);
          console.log("✅ 쿠키 동의 처리 완료");
          await delay(1000);
          break;
        } catch {
          // 해당 버튼이 없으면 다음 버튼 시도
        }
      }
    } catch {
      // 쿠키 팝업이 없으면 무시
      console.log("ℹ️ 쿠키 동의 팝업 없음");
    }
  }

  /**
   * 지정된 횟수만큼 페이지를 스크롤합니다.
   * @param config - 크롤링 설정
   */
  private async performScrolling(config: CrawlConfig): Promise<void> {
    if (!this.page) return;

    console.log(`📜 ${config.scrollCount}회 스크롤을 시작합니다...`);

    for (let i = 0; i < config.scrollCount; i++) {
      console.log(`   스크롤 ${i + 1}/${config.scrollCount}...`);

      // 페이지 끝까지 스크롤
      await this.page.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
      });

      // 스크롤 후 대기 (동적 콘텐츠 로딩 기다리기)
      await delay(config.scrollDelay || 2000);

      // 로딩 스피너가 있으면 추가 대기
      try {
        await this.page.waitForSelector(".skeleton-loader", { timeout: 1000 });
        await this.page.waitForSelector(".skeleton-loader", {
          hidden: true,
          timeout: 5000,
        });
      } catch {
        // 스피너가 없거나 타임아웃되면 계속 진행
      }
    }

    console.log("✅ 스크롤 완료");
  }

  /**
   * 페이지에서 영상 데이터를 추출합니다.
   * @returns 추출된 영상 정보 배열
   */
  private async extractVideoData(): Promise<VideoInfo[]> {
    if (!this.page) return [];

    console.log("📊 영상 데이터를 추출하는 중...");

    const videos = await this.page.evaluate(() => {
      const videoElements = document.querySelectorAll(
        "div#contents > ytd-video-renderer, div#contents > ytd-rich-item-renderer"
      );
      const videoData: VideoInfo[] = [];

      videoElements.forEach((element) => {
        try {
          // 제목 추출
          const titleElement = element.querySelector(
            "#video-title, #dismissible #details #meta h3 a, a#video-title-link"
          );
          const title = titleElement?.textContent?.trim() || "제목 없음";

          // 채널명 추출
          const channelElement = element.querySelector(
            "#byline a, #channel-info #channel-name a, .ytd-channel-name a"
          );
          const channelName =
            channelElement?.textContent?.trim() || "채널 없음";

          // URL 추출
          const linkElement = element.querySelector(
            "#video-title, #dismissible #details #meta h3 a, a#video-title-link"
          ) as HTMLAnchorElement;
          let url = "링크 없음";
          if (linkElement?.href) {
            url = linkElement.href.startsWith("http")
              ? linkElement.href
              : `https://www.youtube.com${linkElement.href}`;
          }

          // 조회수 추출
          const viewElement = element.querySelector(
            "#metadata-line span:first-child, .style-scope.ytd-video-meta-block:first-child"
          );
          const viewCount = viewElement?.textContent?.trim() || "조회수 없음";

          // 썸네일 추출
          const thumbnailElement = element.querySelector(
            "img"
          ) as HTMLImageElement;
          const thumbnail =
            thumbnailElement?.src ||
            thumbnailElement?.getAttribute("data-src") ||
            "썸네일 없음";

          // 영상 길이 추출
          const durationElement = element.querySelector(
            ".ytd-thumbnail-overlay-time-status-renderer, #overlays .badge-shape-wiz__text"
          );
          const duration = durationElement?.textContent?.trim() || "";

          // 업로드 날짜 추출 (조회수 다음에 보통 위치)
          const uploadElement = element.querySelector(
            "#metadata-line span:nth-child(2), .style-scope.ytd-video-meta-block:nth-child(2)"
          );
          const uploadDate = uploadElement?.textContent?.trim() || "";

          // 유효한 데이터가 있는 경우만 추가
          if (title !== "제목 없음" && channelName !== "채널 없음") {
            videoData.push({
              title,
              channelName,
              viewCount,
              url,
              thumbnail,
              duration: duration || undefined,
              uploadDate: uploadDate || undefined,
              commentCount: undefined, // 유튜브에서 검색 결과 페이지에서는 댓글 수를 직접 확인하기 어려움
            });
          }
        } catch (error) {
          console.warn("영상 데이터 추출 중 오류:", error);
        }
      });

      return videoData;
    });

    // 중복 제거 (URL 기준)
    const uniqueVideos = videos.filter(
      (video, index, self) =>
        index === self.findIndex((v) => v.url === video.url)
    );

    console.log(`✅ ${uniqueVideos.length}개의 고유한 영상 데이터 추출 완료`);
    return uniqueVideos;
  }

  /**
   * 브라우저를 종료합니다.
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      console.log("🔒 브라우저를 종료했습니다.");
    }
  }
}
