import puppeteer, { Browser, Page } from "puppeteer";
import {
  CommentCrawlResult,
  CommentInfo,
  CommentSearchConfig,
  CommentWriteConfig,
} from "../common/types";
import { delay } from "../common/utils";

/**
 * 유튜브 댓글 크롤러 클래스
 * 댓글 검색, 추출, 작성 기능을 제공합니다.
 */
export class YouTubeCommentCrawler {
  private browser: Browser | null = null;
  private page: Page | null = null;

  /**
   * 브라우저를 초기화합니다.
   * @param headless - headless 모드 사용 여부
   */
  async initialize(headless: boolean = true): Promise<void> {
    console.log("🚀 댓글 크롤러 브라우저를 초기화하는 중...");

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
          "--disable-images", // 빠른 로딩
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

      // Screen 정보 정상화
      Object.defineProperty(screen, "colorDepth", {
        get: () => 24,
      });
    });

    // 추가 헤더 설정
    await this.page.setExtraHTTPHeaders({
      "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
      "Accept-Encoding": "gzip, deflate, br",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Upgrade-Insecure-Requests": "1",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-User": "?1",
      "Sec-Fetch-Dest": "document",
    });

    // 뷰포트 설정
    await this.page.setViewport({ width: 1920, height: 1080 });

    console.log("✅ 댓글 크롤러 브라우저 초기화 완료");
  }

  /**
   * 특정 키워드가 포함된 댓글을 랜덤으로 추출합니다.
   * @param config - 댓글 검색 설정
   * @returns 댓글 크롤링 결과
   */
  async searchComments(
    config: CommentSearchConfig
  ): Promise<CommentCrawlResult> {
    if (!this.page) {
      throw new Error("브라우저가 초기화되지 않았습니다.");
    }

    const startTime = new Date();
    console.log(`🔍 댓글 검색을 시작합니다...`);
    console.log(`   영상 URL: ${config.videoUrl}`);
    console.log(`   검색 키워드: "${config.keyword}"`);
    console.log(`   목표 댓글 수: ${config.count || 5}개`);

    try {
      // 유튜브 영상 페이지로 이동
      console.log("📄 영상 페이지 로딩 중...");
      await this.page.goto(config.videoUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });

      // 페이지 로딩 대기
      await delay(3000);

      // 댓글 섹션으로 스크롤
      await this.scrollToComments();

      // 댓글 로드를 위한 스크롤
      const allComments = await this.loadAndExtractComments(
        config.scrollCount || 10
      );

      // 키워드 필터링
      const filteredComments = allComments.filter((comment) =>
        comment.content.toLowerCase().includes(config.keyword.toLowerCase())
      );

      // 랜덤 선택
      const selectedComments = this.selectRandomComments(
        filteredComments,
        config.count || 5
      );

      console.log(
        `✅ 총 ${allComments.length}개 댓글 중 ${filteredComments.length}개가 키워드와 일치`
      );
      console.log(`🎯 랜덤으로 ${selectedComments.length}개 댓글 선택 완료`);

      return {
        totalComments: selectedComments.length,
        comments: selectedComments,
        keyword: config.keyword,
        videoUrl: config.videoUrl,
        crawlTime: startTime,
      };
    } catch (error) {
      console.error("❌ 댓글 크롤링 중 오류가 발생했습니다:", error);
      throw error;
    }
  }

  /**
   * 댓글 섹션으로 스크롤합니다.
   */
  private async scrollToComments(): Promise<void> {
    if (!this.page) return;

    console.log("📜 댓글 섹션으로 스크롤 중...");

    // 댓글 섹션이 나타날 때까지 스크롤
    for (let i = 0; i < 5; i++) {
      await this.page.evaluate(() => {
        window.scrollTo(0, window.scrollY + window.innerHeight);
      });
      await delay(1000);

      // 댓글 섹션이 로드되었는지 확인
      const commentsSection = await this.page.$(
        "#comments, ytd-comments, #comment-teaser"
      );
      if (commentsSection) {
        console.log("✅ 댓글 섹션을 찾았습니다");
        break;
      }
    }

    await delay(2000);
  }

  /**
   * 댓글을 로드하고 추출합니다.
   * @param scrollCount - 스크롤 횟수
   * @returns 추출된 댓글 배열
   */
  private async loadAndExtractComments(
    scrollCount: number
  ): Promise<CommentInfo[]> {
    if (!this.page) return [];

    console.log(`📊 ${scrollCount}회 스크롤하며 댓글 수집 중...`);

    // 댓글 로드를 위한 스크롤
    for (let i = 0; i < scrollCount; i++) {
      console.log(`   스크롤 ${i + 1}/${scrollCount}...`);

      await this.page.evaluate(() => {
        const commentsSection = document.querySelector("#comments");
        if (commentsSection) {
          commentsSection.scrollIntoView({ behavior: "smooth" });
          window.scrollTo(0, document.body.scrollHeight);
        }
      });

      await delay(2000);

      // 더 보기 버튼이 있으면 클릭
      try {
        const showMoreButton = await this.page.$(
          'tp-yt-paper-button[aria-label="더보기"], #more'
        );
        if (showMoreButton) {
          await showMoreButton.click();
          await delay(1000);
        }
      } catch {
        // 더 보기 버튼이 없으면 무시
      }
    }

    // 댓글 데이터 추출
    console.log("🔍 댓글 데이터를 추출하는 중...");

    const comments = await this.page.evaluate(() => {
      const commentElements = document.querySelectorAll(
        "#comment, ytd-comment-thread-renderer, #content-text"
      );

      const extractedComments: CommentInfo[] = [];

      commentElements.forEach((element) => {
        try {
          // 더 구체적인 선택자를 사용하여 댓글 추출
          const commentContainer =
            element.closest("ytd-comment-thread-renderer") || element;

          // 작성자명 추출
          const authorElement = commentContainer.querySelector(
            "#author-text, .author-text, #author-thumbnail + #main #author-text span"
          );
          const authorName = authorElement?.textContent?.trim() || "익명";

          // 댓글 내용 추출
          const contentElement = commentContainer.querySelector(
            "#content-text, .content-text, #comment-content #content-text"
          );
          const content = contentElement?.textContent?.trim();

          // 좋아요 수 추출
          const likeElement = commentContainer.querySelector(
            "#vote-count-middle, .vote-count-middle, #toolbar #like-button #text"
          );
          const likeCount = likeElement?.textContent?.trim() || "0";

          // 작성 시간 추출
          const timeElement = commentContainer.querySelector(
            "#published-time-text, .published-time-text, #header #published-time-text a"
          );
          const publishTime = timeElement?.textContent?.trim();

          if (content && content.length > 5) {
            // 최소 길이 필터
            extractedComments.push({
              authorName,
              content,
              likeCount,
              publishTime,
            });
          }
        } catch (error) {
          console.warn("댓글 추출 중 오류:", error);
        }
      });

      return extractedComments;
    });

    // 중복 제거
    const uniqueComments = comments.filter(
      (comment, index, self) =>
        index === self.findIndex((c) => c.content === comment.content)
    );

    console.log(
      `📈 총 ${uniqueComments.length}개의 고유한 댓글을 수집했습니다`
    );
    return uniqueComments;
  }

  /**
   * 댓글 배열에서 랜덤하게 선택합니다.
   * @param comments - 전체 댓글 배열
   * @param count - 선택할 댓글 수
   * @returns 선택된 댓글 배열
   */
  private selectRandomComments(
    comments: CommentInfo[],
    count: number
  ): CommentInfo[] {
    if (comments.length <= count) {
      return comments;
    }

    const shuffled = [...comments].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
  }

  /**
   * 특정 영상에 댓글을 작성합니다.
   * ⚠️ 주의: 이 기능은 교육/테스트 목적으로만 사용하세요.
   * @param config - 댓글 작성 설정
   */
  async writeComment(config: CommentWriteConfig): Promise<boolean> {
    if (!this.page) {
      throw new Error("브라우저가 초기화되지 않았습니다.");
    }

    console.log("⚠️ 댓글 작성 기능은 교육/테스트 목적으로만 사용하세요.");
    console.log("🚨 YouTube 정책을 준수하고 스팸 활동을 피하세요.");

    try {
      console.log("📄 영상 페이지로 이동 중...");
      await this.page.goto(config.videoUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });

      await delay(3000);

      // 로그인이 필요한 경우
      if (config.loginInfo) {
        console.log("🔐 YouTube 로그인 중...");
        await this.loginToYouTube(config.loginInfo, config.videoUrl);
      } else {
        // 로그인이 필요 없는 경우에만 페이지가 제대로 로드되었는지 확인
        console.log("📍 페이지 로딩 상태 확인 중...");
        await delay(2000);
      }

      // 댓글 섹션으로 스크롤
      await this.scrollToComments();

      // 댓글 작성 프로세스 시작
      console.log("✍️ 댓글 작성을 시도합니다...");

      // 여러 가지 댓글 입력 방법 시도
      const success = await this.tryMultipleCommentMethods(config.comment);

      if (success) {
        console.log("✅ 댓글이 성공적으로 작성되었습니다!");

        // 결과 확인을 위해 잠시 대기
        console.log("📋 결과 확인 중... (10초 대기)");
        await delay(10000);

        return true;
      } else {
        console.log("❌ 댓글 작성에 실패했습니다.");
        console.log("💡 다음을 확인해보세요:");
        console.log("   - 로그인이 되어있는지");
        console.log("   - 댓글 기능이 비활성화되지 않았는지");
        console.log("   - 네트워크 연결 상태");
        return false;
      }
    } catch (error) {
      console.error("❌ 댓글 작성 중 오류가 발생했습니다:", error);
      return false;
    }
  }

  /**
   * 다양한 방법으로 댓글 작성을 시도합니다.
   * @param comment - 작성할 댓글 내용
   * @returns 성공 여부
   */
  private async tryMultipleCommentMethods(comment: string): Promise<boolean> {
    if (!this.page) return false;

    const methods = [
      // 방법 1: 기본 댓글 입력
      async () => {
        console.log("시도 1: 기본 댓글 입력 방법");

        await this.page!.click("#placeholder-area");
        await delay(500);

        await this.page!.waitForSelector("#contenteditable-root", {
          timeout: 5000,
        });
        await this.page!.click("#contenteditable-root");
        await this.page!.type("#contenteditable-root", comment, { delay: 50 });
        await delay(1000);

        const submitBtn = await this.page!.$("#submit-button button");
        if (submitBtn) {
          await submitBtn.click();
          return true;
        }
        return false;
      },

      // 방법 2: 대체 선택자 사용
      async () => {
        console.log("시도 2: 대체 선택자 방법");

        await this.page!.click("div[id='placeholder-area']");
        await delay(500);

        const textArea = await this.page!.$("div[contenteditable='true']");
        if (textArea) {
          await textArea.click();
          await textArea.type(comment, { delay: 50 });
          await delay(1000);

          const buttons = await this.page!.$$("tp-yt-paper-button");
          for (const button of buttons) {
            const text = await button.evaluate((el) => el.textContent);
            if (text && (text.includes("댓글") || text.includes("Comment"))) {
              await button.click();
              return true;
            }
          }
        }
        return false;
      },

      // 방법 3: JavaScript 실행
      async () => {
        console.log("시도 3: JavaScript 직접 실행");

        return await this.page!.evaluate((commentText) => {
          // 댓글 입력란을 찾아서 직접 조작
          const placeholderArea = document.querySelector("#placeholder-area");
          if (placeholderArea) {
            (placeholderArea as HTMLElement).click();

            setTimeout(() => {
              const editableDiv = document.querySelector(
                "#contenteditable-root"
              ) as HTMLElement;
              if (editableDiv) {
                editableDiv.focus();
                editableDiv.textContent = commentText;

                // 게시 버튼 찾기
                const submitButton = document.querySelector(
                  "#submit-button button"
                ) as HTMLElement;
                if (submitButton) {
                  submitButton.click();
                  return true;
                }
              }
            }, 1000);
          }
          return false;
        }, comment);
      },
    ];

    // 각 방법을 순차적으로 시도
    for (let i = 0; i < methods.length; i++) {
      try {
        const result = await methods[i]();
        if (result) {
          console.log(`✅ 방법 ${i + 1}로 성공했습니다!`);
          return true;
        }
      } catch (error) {
        console.log(
          `⚠️ 방법 ${i + 1} 실패:`,
          error instanceof Error ? error.message : error
        );
      }

      await delay(2000); // 다음 시도 전 대기
    }

    return false;
  }

  /**
   * YouTube에 자동 로그인합니다.
   * @param loginInfo - 로그인 정보
   * @param returnUrl - 로그인 후 돌아갈 URL
   */
  private async loginToYouTube(
    loginInfo: { email: string; password: string },
    returnUrl: string
  ): Promise<void> {
    if (!this.page) return;

    console.log("🔐 YouTube 로그인 프로세스 시작...");

    // Google 로그인 페이지로 이동
    await this.page.goto("https://accounts.google.com/signin", {
      waitUntil: "domcontentloaded",
    });

    await delay(3000);

    // 이메일 입력
    console.log("📧 이메일 입력 중...");
    const emailInput = await this.page.$("#identifierId");
    if (emailInput) {
      await emailInput.type(loginInfo.email, { delay: 150 });

      const nextButton = await this.page.$("#identifierNext button");
      if (nextButton) {
        await nextButton.click();
        await delay(4000);
      }
    }

    // 보안 경고창 체크 및 처리 (여러 번 시도)
    await this.handleSecurityWarnings();
    await delay(2000);

    // 추가 경고창이 있을 수 있으니 한 번 더 체크
    await this.handleSecurityWarnings();

    // 비밀번호 입력
    console.log("🔑 비밀번호 입력 중...");

    // 더 유연한 비밀번호 입력란 찾기
    const passwordSelectors = [
      'input[type="password"]',
      "#password input",
      'input[name="password"]',
      'input[autocomplete="current-password"]',
      'input[aria-label*="password"]',
      'input[aria-label*="비밀번호"]',
    ];

    let passwordInput = null;

    // 여러 선택자로 비밀번호 입력란 찾기
    for (const selector of passwordSelectors) {
      try {
        await this.page.waitForSelector(selector, { timeout: 3000 });
        passwordInput = await this.page.$(selector);
        if (passwordInput) {
          console.log(`✅ 비밀번호 입력란을 찾았습니다: ${selector}`);
          break;
        }
      } catch (error) {
        // 해당 선택자로 찾지 못하면 다음 시도
        continue;
      }
    }

    if (!passwordInput) {
      console.log("⚠️ 자동으로 비밀번호 입력란을 찾지 못했습니다.");
      console.log("🔍 브라우저에서 수동으로 비밀번호를 입력해주세요.");

      await new Promise<void>((resolve) => {
        const rl = require("readline").createInterface({
          input: process.stdin,
          output: process.stdout,
        });
        rl.question(
          "✅ 비밀번호 입력이 완료되었다면 Enter를 눌러주세요...",
          () => {
            rl.close();
            resolve();
          }
        );
      });
    } else {
      // 자동 비밀번호 입력
      try {
        // 입력란 클릭하여 포커스
        await passwordInput.click();
        await delay(1000);

        // 기존 내용 지우고 새로 입력
        await passwordInput.evaluate((input: Element) => {
          (input as HTMLInputElement).value = "";
        });

        await passwordInput.type(loginInfo.password, { delay: 150 });
        await delay(2000);

        // 비밀번호 다음 버튼 클릭
        const passwordNext = await this.page.$(
          "#passwordNext button, button[type='submit']"
        );
        if (passwordNext) {
          await passwordNext.click();
          await delay(6000);
        }
      } catch (error) {
        console.log("⚠️ 자동 비밀번호 입력 실패, 수동 입력을 진행해주세요.");

        await new Promise<void>((resolve) => {
          const rl = require("readline").createInterface({
            input: process.stdin,
            output: process.stdout,
          });
          rl.question(
            "✅ 수동 비밀번호 입력이 완료되었다면 Enter를 눌러주세요...",
            () => {
              rl.close();
              resolve();
            }
          );
        });
      }
    }

    // 추가 보안 검증이나 2단계 인증 대기
    await this.handleAdditionalSecurity();

    console.log("✅ 로그인 완료");

    // YouTube로 돌아가기
    console.log("📄 YouTube로 돌아가는 중...");
    await this.page.goto(returnUrl, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    await delay(4000);
  }

  /**
   * Google 로그인 과정에서 나타나는 보안 경고창을 처리합니다.
   */
  private async handleSecurityWarnings(): Promise<void> {
    if (!this.page) return;

    try {
      console.log("🔍 보안 경고창 확인 중...");

      // 페이지 내용 확인
      const pageContent = await this.page.content();
      const hasSecurityWarning =
        pageContent.includes("안전하지 않을 수") ||
        pageContent.includes("may not be secure") ||
        pageContent.includes("This browser or app may not be secure") ||
        pageContent.includes("Try using a different browser");

      if (hasSecurityWarning) {
        console.log("⚠️ 보안 경고 감지! 경고창을 처리합니다...");

        // 다양한 "계속 진행" 버튼 시도
        const continueSelectors = [
          'button:contains("계속")',
          'button:contains("Continue")',
          'button:contains("확인")',
          'button:contains("OK")',
          'div[data-value="signIn"]',
          'button[data-action="confirm"]',
          'button[jsname="LgbsSe"]',
          '[role="button"]',
          'button[type="button"]',
        ];

        let foundButton = false;

        for (const selector of continueSelectors) {
          try {
            const buttons = await this.page.$$(selector);
            for (const button of buttons) {
              const text = await button.evaluate(
                (el) => el.textContent?.toLowerCase() || ""
              );
              const ariaLabel = await button.evaluate(
                (el) => el.getAttribute("aria-label")?.toLowerCase() || ""
              );

              if (
                text.includes("계속") ||
                text.includes("continue") ||
                text.includes("확인") ||
                text.includes("ok") ||
                text.includes("로그인") ||
                text.includes("sign in") ||
                ariaLabel.includes("계속") ||
                ariaLabel.includes("continue")
              ) {
                console.log(`🔗 "${text || ariaLabel}" 버튼 클릭 시도...`);
                await button.click();
                await delay(3000);
                foundButton = true;
                break;
              }
            }
            if (foundButton) break;
          } catch (error) {
            continue;
          }
        }

        if (!foundButton) {
          console.log("⚠️ 자동으로 경고창을 처리할 수 없습니다.");
          console.log(
            "🔍 브라우저에서 수동으로 '계속' 또는 '확인' 버튼을 눌러주세요."
          );

          await new Promise<void>((resolve) => {
            const rl = require("readline").createInterface({
              input: process.stdin,
              output: process.stdout,
            });
            rl.question(
              "✅ 경고창 처리가 완료되었다면 Enter를 눌러주세요...",
              () => {
                rl.close();
                resolve();
              }
            );
          });
        }
      }

      // JavaScript로 추가 경고창 체크 및 처리
      await this.page.evaluate(() => {
        // 모든 버튼에서 "계속", "확인" 텍스트가 있는 것 클릭
        const buttons = Array.from(
          document.querySelectorAll('button, [role="button"]')
        );
        buttons.forEach((button) => {
          const text = button.textContent?.toLowerCase() || "";
          if (
            text.includes("계속") ||
            text.includes("continue") ||
            text.includes("확인") ||
            text.includes("ok")
          ) {
            (button as HTMLElement).click();
          }
        });
      });

      await delay(2000);
    } catch (error) {
      console.log(
        "⚠️ 보안 경고창 처리 중 오류 (무시하고 계속):",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * 2단계 인증이나 추가 보안 검증을 처리합니다.
   */
  private async handleAdditionalSecurity(): Promise<void> {
    if (!this.page) return;

    try {
      // 2단계 인증 화면이 나타났는지 체크
      const twoFactorElements = [
        "#totpPin", // 인증번호 입력
        'input[aria-label*="인증"]',
        'input[placeholder*="코드"]',
        'input[type="tel"]',
      ];

      let needsManualVerification = false;

      for (const selector of twoFactorElements) {
        const element = await this.page.$(selector);
        if (element) {
          needsManualVerification = true;
          break;
        }
      }

      if (needsManualVerification) {
        console.log("🔐 2단계 인증이 필요합니다.");
        console.log(
          "📱 휴대폰에서 인증번호를 확인하고 브라우저에서 입력해주세요."
        );

        // 사용자가 2단계 인증을 완료할 때까지 대기
        await new Promise<void>((resolve) => {
          const rl = require("readline").createInterface({
            input: process.stdin,
            output: process.stdout,
          });
          rl.question(
            "✅ 2단계 인증이 완료되었다면 Enter를 눌러주세요...",
            () => {
              rl.close();
              resolve();
            }
          );
        });
      }

      // 추가 보안 확인 페이지가 있는지 체크
      const currentUrl = this.page.url();
      if (
        currentUrl.includes("signin/challenge") ||
        currentUrl.includes("verifyaccount")
      ) {
        console.log("🛡️ 추가 보안 확인이 필요할 수 있습니다.");
        console.log("🔍 브라우저에서 추가 보안 절차를 완료해주세요.");

        await new Promise<void>((resolve) => {
          const rl = require("readline").createInterface({
            input: process.stdin,
            output: process.stdout,
          });
          rl.question(
            "✅ 보안 확인이 완료되었다면 Enter를 눌러주세요...",
            () => {
              rl.close();
              resolve();
            }
          );
        });
      }
    } catch (error) {
      console.log(
        "⚠️ 추가 보안 처리 중 오류 (무시하고 계속):",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * 브라우저를 종료합니다.
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      console.log("🔒 댓글 크롤러 브라우저를 종료했습니다.");
    }
  }
}
