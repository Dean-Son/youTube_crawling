/**
 * 유튜브 영상 정보를 나타내는 인터페이스
 */
export interface VideoInfo {
  /** 영상 제목 */
  title: string;
  /** 채널명 */
  channelName: string;
  /** 조회수 (텍스트 형태) */
  viewCount: string;
  /** 영상 URL */
  url: string;
  /** 영상 미리보기 썸네일 URL */
  thumbnail: string;
  /** 댓글 수 (텍스트 형태) */
  commentCount?: string;
  /** 업로드 날짜 (텍스트 형태) */
  uploadDate?: string;
  /** 영상 길이 */
  duration?: string;
}

/**
 * 크롤링 설정을 나타내는 인터페이스
 */
export interface CrawlConfig {
  /** 검색할 태그/키워드 */
  searchTag: string;
  /** 스크롤 횟수 */
  scrollCount: number;
  /** 각 스크롤 간격 (milliseconds) */
  scrollDelay?: number;
  /** 페이지 로딩 대기 시간 (milliseconds) */
  pageLoadDelay?: number;
}

/**
 * CSV 저장 옵션을 나타내는 인터페이스
 */
export interface CsvOptions {
  /** 파일명 (기본값: youtube_videos.csv) */
  fileName?: string;
  /** 파일 경로 (기본값: 현재 디렉토리) */
  filePath?: string;
}

/**
 * 크롤링 결과를 나타내는 인터페이스
 */
export interface CrawlResult {
  /** 총 수집된 영상 수 */
  totalVideos: number;
  /** 실제 수집된 영상 데이터 */
  videos: VideoInfo[];
  /** 크롤링 시작 시간 */
  startTime: Date;
  /** 크롤링 완료 시간 */
  endTime: Date;
  /** 사용된 검색 태그 */
  searchTag: string;
}

/**
 * 유튜브 댓글 정보를 나타내는 인터페이스
 */
export interface CommentInfo {
  /** 댓글 작성자 닉네임 */
  authorName: string;
  /** 댓글 내용 */
  content: string;
  /** 좋아요 수 */
  likeCount: string;
  /** 댓글 작성 시간 */
  publishTime?: string;
  /** 댓글 ID */
  commentId?: string;
}

/**
 * 댓글 검색 설정을 나타내는 인터페이스
 */
export interface CommentSearchConfig {
  /** 영상 URL */
  videoUrl: string;
  /** 검색할 키워드 */
  keyword: string;
  /** 가져올 댓글 수 (기본값: 5) */
  count?: number;
  /** 스크롤 횟수 (기본값: 10) */
  scrollCount?: number;
}

/**
 * 댓글 작성 설정을 나타내는 인터페이스
 */
export interface CommentWriteConfig {
  /** 영상 URL */
  videoUrl: string;
  /** 작성할 댓글 내용 */
  comment: string;
  /** 브라우저 headless 모드 여부 (true: 창 안보임, false: 창 보임) */
  headlessMode?: boolean;
  /** 로그인 정보 (선택사항) */
  loginInfo?: {
    email: string;
    password: string;
  };
}

/**
 * 댓글 크롤링 결과를 나타내는 인터페이스
 */
export interface CommentCrawlResult {
  /** 검색된 댓글 수 */
  totalComments: number;
  /** 댓글 데이터 배열 */
  comments: CommentInfo[];
  /** 사용된 키워드 */
  keyword: string;
  /** 영상 URL */
  videoUrl: string;
  /** 크롤링 시간 */
  crawlTime: Date;
}

/**
 * YouTube API 설정을 나타내는 인터페이스
 */
export interface YouTubeApiConfig {
  /** Google Cloud API Key */
  apiKey: string;
  /** OAuth 2.0 클라이언트 ID */
  clientId: string;
  /** OAuth 2.0 클라이언트 시크릿 */
  clientSecret: string;
  /** 리디렉션 URI */
  redirectUri?: string;
}

/**
 * YouTube API 댓글 작성 설정
 */
export interface ApiCommentWriteConfig {
  /** 영상 ID (YouTube URL에서 추출) */
  videoId: string;
  /** 작성할 댓글 내용 */
  comment: string;
}

/**
 * 영상 플레이어 설정
 */
export interface VideoPlayerConfig {
  /** 영상 URL 또는 영상 ID */
  videoUrl: string;
  /** 자동 재생 여부 */
  autoplay?: boolean;
  /** 음소거 여부 */
  muted?: boolean;
  /** 전체 화면으로 열기 여부 */
  fullscreen?: boolean;
}
