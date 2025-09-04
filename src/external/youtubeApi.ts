import { OAuth2Client } from "google-auth-library";
import { google, youtube_v3 } from "googleapis";
import { ApiCommentWriteConfig, YouTubeApiConfig } from "../common/types";
import { askQuestion } from "../common/utils";

/**
 * YouTube Data API를 사용한 댓글 작성 클래스
 */
export class YouTubeApiService {
  private youtube: youtube_v3.Youtube | null = null;
  private oauth2Client: OAuth2Client | null = null;

  /**
   * YouTube API 서비스를 초기화합니다.
   */
  async initialize(): Promise<void> {
    console.log("🔧 YouTube API 서비스를 초기화하는 중...");

    // API 설정 정보 요청
    const config = await this.getApiConfig();

    // OAuth2 클라이언트 설정
    this.oauth2Client = new google.auth.OAuth2(
      config.clientId,
      config.clientSecret,
      config.redirectUri || "urn:ietf:wg:oauth:2.0:oob"
    );

    // YouTube API 클라이언트 설정
    this.youtube = google.youtube({
      version: "v3",
      auth: this.oauth2Client,
    });

    console.log("✅ YouTube API 서비스 초기화 완료");
  }

  /**
   * 사용자로부터 API 설정 정보를 입력받습니다.
   */
  private async getApiConfig(): Promise<YouTubeApiConfig> {
    console.log("\n=== YouTube API 설정 ===");
    console.log("📋 Google Cloud Console에서 다음 정보를 가져와주세요:");
    console.log("   1. https://console.cloud.google.com/");
    console.log("   2. API 및 서비스 > 사용자 인증 정보");
    console.log("   3. YouTube Data API v3 활성화");
    console.log("");

    const apiKey = await askQuestion("🔑 API Key를 입력하세요: ");
    const clientId = await askQuestion("🆔 OAuth 클라이언트 ID를 입력하세요: ");
    const clientSecret = await askQuestion(
      "🔐 OAuth 클라이언트 시크릿을 입력하세요: "
    );

    return {
      apiKey,
      clientId,
      clientSecret,
      redirectUri: "urn:ietf:wg:oauth:2.0:oob",
    };
  }

  /**
   * OAuth 인증을 수행합니다.
   */
  async authenticate(): Promise<void> {
    if (!this.oauth2Client) {
      throw new Error("OAuth2 클라이언트가 초기화되지 않았습니다.");
    }

    console.log("🔐 OAuth 인증을 시작합니다...");

    // 인증 URL 생성
    const authUrl = this.oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: [
        "https://www.googleapis.com/auth/youtube.force-ssl",
        "https://www.googleapis.com/auth/youtube",
      ],
    });

    console.log("\n🌐 다음 URL을 브라우저에서 열어 인증을 완료하세요:");
    console.log(authUrl);
    console.log("\n📋 인증 완료 후 표시되는 코드를 복사해주세요.");

    // 브라우저에서 인증 URL 자동으로 열기
    try {
      const open = require("open");
      await open(authUrl);
      console.log("✅ 브라우저에서 인증 페이지가 열렸습니다.");
    } catch (error) {
      console.log(
        "⚠️ 브라우저 자동 열기 실패. 위의 URL을 수동으로 복사해주세요."
      );
    }

    // 인증 코드 입력받기
    const code = await askQuestion("\n🎫 인증 코드를 입력하세요: ");

    try {
      // 인증 코드로 토큰 받기
      const { tokens } = await this.oauth2Client.getToken(code);
      this.oauth2Client.setCredentials(tokens);

      console.log("✅ OAuth 인증이 완료되었습니다!");

      // 토큰을 파일에 저장 (선택사항)
      const saveToken = await askQuestion(
        "토큰을 파일에 저장하시겠습니까? (y/n): "
      );
      if (
        saveToken.toLowerCase() === "y" ||
        saveToken.toLowerCase() === "yes"
      ) {
        await this.saveTokens(tokens);
      }
    } catch (error) {
      throw new Error(
        `인증 실패: ${error instanceof Error ? error.message : error}`
      );
    }
  }

  /**
   * 토큰을 파일에 저장합니다.
   */
  private async saveTokens(tokens: any): Promise<void> {
    const fs = require("fs");
    const path = require("path");

    try {
      const tokenPath = path.join(process.cwd(), "youtube_tokens.json");
      fs.writeFileSync(tokenPath, JSON.stringify(tokens, null, 2));
      console.log(`💾 토큰이 저장되었습니다: ${tokenPath}`);
      console.log("⚠️ 보안을 위해 이 파일을 안전하게 보관하세요!");
    } catch (error) {
      console.log(
        "⚠️ 토큰 저장 실패:",
        error instanceof Error ? error.message : error
      );
    }
  }

  /**
   * YouTube 영상에 댓글을 작성합니다.
   */
  async writeComment(config: ApiCommentWriteConfig): Promise<boolean> {
    if (!this.youtube) {
      throw new Error("YouTube API가 초기화되지 않았습니다.");
    }

    if (!this.oauth2Client || !this.oauth2Client.credentials) {
      throw new Error("OAuth 인증이 완료되지 않았습니다.");
    }

    console.log("✍️ YouTube API로 댓글을 작성합니다...");

    try {
      const response = await this.youtube.commentThreads.insert({
        part: ["snippet"],
        requestBody: {
          snippet: {
            topLevelComment: {
              snippet: {
                textOriginal: config.comment,
                videoId: config.videoId,
              },
            },
          },
        },
      });

      if (response.status === 200) {
        console.log("✅ 댓글이 성공적으로 작성되었습니다!");
        console.log(`📝 댓글 ID: ${response.data.id}`);
        return true;
      } else {
        console.log("❌ 댓글 작성 실패:", response.statusText);
        return false;
      }
    } catch (error: any) {
      console.error("❌ YouTube API 댓글 작성 오류:", error.message || error);

      if (error.code === 403) {
        console.log("💡 가능한 원인:");
        console.log("   - API 할당량 초과");
        console.log("   - 댓글 기능이 비활성화된 영상");
        console.log("   - 필요한 권한이 없는 API 키");
      }

      return false;
    }
  }

  /**
   * YouTube URL에서 비디오 ID를 추출합니다.
   */
  static extractVideoId(url: string): string | null {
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
   * API 서비스를 정리합니다.
   */
  async cleanup(): Promise<void> {
    console.log("🧹 YouTube API 서비스를 정리합니다.");
  }
}
