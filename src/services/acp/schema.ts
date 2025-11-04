/**
 * ACP (Agent Client Protocol) Types
 *
 * Re-exports all types from the official @agentclientprotocol/sdk
 * No need to reimplement - the SDK provides everything we need!
 */

// Re-export everything from the official ACP SDK
export type {
	// Agent interface types
	Agent,
	Client,

	// Request/Response types
	InitializeRequest,
	InitializeResponse,
	NewSessionRequest,
	NewSessionResponse,
	LoadSessionRequest,
	LoadSessionResponse,
	PromptRequest,
	PromptResponse,
	SetSessionModeRequest,
	SetSessionModeResponse,
	SetSessionModelRequest,
	SetSessionModelResponse,
	AuthenticateRequest,
	AuthenticateResponse,
	CancelNotification,

	// File operations
	ReadTextFileRequest,
	ReadTextFileResponse,
	WriteTextFileRequest,
	WriteTextFileResponse,

	// Permission system
	RequestPermissionRequest,
	RequestPermissionResponse,

	// Terminal operations
	CreateTerminalRequest,
	CreateTerminalResponse,
	TerminalOutputRequest,
	TerminalOutputResponse,
	ReleaseTerminalRequest,
	ReleaseTerminalResponse,
	WaitForTerminalExitRequest,
	WaitForTerminalExitResponse,

	// Session updates
	SessionNotification,

	// Content types
	ContentBlock,
	Implementation,
	AgentCapabilities,
	ClientCapabilities,

	// Connection types
	AgentSideConnection,
	ClientSideConnection,
	TerminalHandle,

	// Error types
	RequestError,
} from "@agentclientprotocol/sdk"

// Re-export constants if needed
export { PROTOCOL_VERSION } from "@agentclientprotocol/sdk"
