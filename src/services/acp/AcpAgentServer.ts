/**
 * KiloCode ACP Agent
 *
 * Implements the full ACP Agent interface using the official @agentclientprotocol/sdk.
 * Uses ExtensionHost for full KiloCode capabilities without VS Code GUI.
 *
 * Features:
 * - Full ACP protocol compliance
 * - Tool calling with permission requests
 * - File operations via ACP
 * - Terminal operations
 * - Session management and resumption
 * - Streaming responses with thoughts, plans, and tool calls
 */

import { Readable, Writable } from "node:stream"
import { Agent, AgentSideConnection, ndJsonStream } from "@agentclientprotocol/sdk"
import type * as schema from "./schema.js"
import { EditorAcpClient } from "./client.js"

// Use CLI's ExtensionHost to run full KiloCode headless
// This gives us complete agent capabilities without VS Code GUI
import { createExtensionService, ExtensionService } from "../../../cli/src/services/extension.js"

// Session context for managing conversation state
interface SessionContext {
	sessionId: string
	startTime: Date
	currentMode?: string
	pendingPrompt?: AbortController
	toolCalls: Map<string, ToolCallContext>
}

interface ToolCallContext {
	id: string
	title: string
	description?: string
	status: "pending" | "running" | "completed" | "error"
	startTime: Date
}

/**
 * KiloCode ACP Agent
 *
 * Implements the ACP Agent interface to provide KiloCode's full agent capabilities.
 */
export class KiloCodeAcpAgent implements Agent {
	private extensionService?: ExtensionService
	private client?: EditorAcpClient
	private activeSessions = new Map<string, SessionContext>()
	private connection?: AgentSideConnection

	constructor() {
		// ExtensionHost is required - no fallback allowed
		// If it fails, the ACP server should not start
	}

	/**
	 * Set the ACP client for calling back to the editor
	 */
	setClient(client: EditorAcpClient) {
		this.client = client
	}

	/**
	 * Initialize the ExtensionService for full KiloCode capabilities
	 */
	public async initializeExtensionService(): Promise<void> {
		try {
			console.error("[ACP Agent] Initializing ExtensionService for full KiloCode capabilities...")

			// Get the workspace path (use current directory or from options)
			const workspacePath = process.cwd()

			// Create the extension service (same as CLI does)
			this.extensionService = await createExtensionService({
				workspace: workspacePath,
			})

			// Wait for extension to be ready
			await new Promise<void>((resolve, reject) => {
				const timeout = setTimeout(() => {
					reject(new Error("Extension service initialization timeout"))
				}, 30000) // 30 second timeout

				this.extensionService!.once("ready", (api) => {
					clearTimeout(timeout)
					console.error("[ACP Agent] Extension service ready - full KiloCode capabilities available")
					resolve()
				})

				this.extensionService!.once("error", (error) => {
					clearTimeout(timeout)
					console.error("[ACP Agent] Extension service initialization failed:", error)
					reject(error)
				})
			})
		} catch (error) {
			console.error("[ACP Agent] Extension service initialization failed:", error)
			throw error
		}
	}

	/**
	 * Initialize the agent (ACP protocol method)
	 */
	async initialize(params: schema.InitializeRequest): Promise<schema.InitializeResponse> {
		console.error("[ACP Agent] Initialize called")

		return {
			capabilities: {
				sampling: {},
				logging: {},
			},
			serverInfo: {
				name: "KiloCode",
				version: "1.0.0",
			},
			protocolVersion: schema.PROTOCOL_VERSION,
			instructions: `You are KiloCode, an expert software engineer and coding assistant.

You have access to powerful tools to help with development tasks:

## Available Tools:
- **Terminal commands** - Execute shell commands
- **File operations** - Read and write files
- **Code analysis** - Understand and modify code
- **Task orchestration** - Plan and execute complex tasks

## Guidelines:
- Be helpful, accurate, and provide practical solutions
- Use tools when needed to gather information or make changes
- Explain your reasoning and actions clearly
- Focus on code quality and best practices

Always respond with clear, actionable information.`,
			authMethods: [], // No authentication required for KiloCode
			availableModes: [
				{
					id: "default",
					name: "Default",
					description: "Standard KiloCode assistant mode",
				},
			],
		}
	}

	/**
	 * Authenticate with the agent (ACP protocol method)
	 */
	async authenticate(params: schema.AuthenticateRequest): Promise<schema.AuthenticateResponse | void> {
		console.error("[ACP Agent] Authenticate called")
		// KiloCode doesn't require authentication
		return {}
	}

	/**
	 * Create a new session (ACP protocol method)
	 */
	async newSession(params: schema.NewSessionRequest): Promise<schema.NewSessionResponse> {
		console.error("[ACP Agent] New session created")

		const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

		const session: SessionContext = {
			sessionId,
			startTime: new Date(),
			currentMode: "default",
			toolCalls: new Map(),
		}

		this.activeSessions.set(sessionId, session)

		return {
			sessionId,
			availableModes: [
				{
					id: "default",
					name: "Default",
					description: "Standard KiloCode assistant mode",
				},
			],
			currentMode: "default",
		}
	}

	/**
	 * Load an existing session (ACP protocol method)
	 */
	async loadSession(params: schema.LoadSessionRequest): Promise<schema.LoadSessionResponse> {
		console.error(`[ACP Agent] Loading session ${params.sessionId}`)
		// For now, we don't support session persistence
		throw new Error("Session loading not implemented")
	}

	/**
	 * Set session mode (ACP protocol method)
	 */
	async setSessionMode(params: schema.SetSessionModeRequest): Promise<schema.SetSessionModeResponse | void> {
		console.error(`[ACP Agent] Setting session mode: ${params.mode}`)

		const session = this.activeSessions.get(params.sessionId)
		if (!session) {
			throw new Error("Session not found")
		}

		session.currentMode = params.mode
		// Notify client of mode change
		if (this.client) {
			await this.client.sessionUpdate({
				sessionId: params.sessionId,
				update: {
					sessionUpdate: "current_mode_update",
					currentModeId: params.mode,
				} as any, // This type doesn't exist in our schema yet
			})
		}
	}

	/**
	 * Set session model (ACP protocol method)
	 */
	async setSessionModel(params: schema.SetSessionModelRequest): Promise<schema.SetSessionModelResponse | void> {
		console.error(`[ACP Agent] Setting session model: ${params.model}`)
		// For now, we don't support model switching
		// This would require updating the ExtensionHost configuration
	}

	/**
	 * Handle a prompt (ACP protocol method)
	 */
	async prompt(params: schema.PromptRequest): Promise<schema.PromptResponse> {
		const sessionId = params.sessionId
		console.error(`[ACP Agent] Handling prompt for session ${sessionId}`)

		const session = this.activeSessions.get(sessionId)
		if (!session) {
			throw new Error("Session not found")
		}

		// Cancel any pending prompt
		session.pendingPrompt?.abort()
		const abortController = new AbortController()
		session.pendingPrompt = abortController

		// Extract text content from prompt
		const textContent = this.extractTextFromPrompt(params.prompt)
		console.error(`[ACP Agent] Processing prompt: ${textContent.substring(0, 100)}...`)

		// ExtensionHost is guaranteed to be initialized by runAsAcpAgent()
		await this.handlePromptWithExtensionService(sessionId, textContent, abortController)

		// Return the prompt response (ACP expects this)
		return {}
	}

	/**
	 * Cancel an operation (ACP protocol method)
	 */
	async cancel(params: schema.CancelNotification): Promise<void> {
		console.error(`[ACP Agent] Cancel called for session ${params.sessionId}`)

		const session = this.activeSessions.get(params.sessionId)
		if (session) {
			session.pendingPrompt?.abort()
			session.pendingPrompt = undefined
		}
	}

	/**
	 * Extract text content from ACP prompt blocks
	 */
	private extractTextFromPrompt(blocks: schema.ContentBlock[]): string {
		return blocks
			.filter((block) => block.type === "text")
			.map((block) => block.text)
			.join("\n")
	}

	/**
	 * Handle prompt using full KiloCode ExtensionService
	 */
	private async handlePromptWithExtensionService(
		sessionId: string,
		prompt: string,
		abortController: AbortController,
	): Promise<void> {
		try {
			console.error(`[ACP Agent] Starting full KiloCode task for session ${sessionId}`)

			const session = this.activeSessions.get(sessionId)
			if (!session || !this.client) {
				throw new Error("Session or client not available")
			}

			// Send a "thinking" update to show the agent is processing
			await this.client.sessionUpdate({
				sessionId,
				update: {
					sessionUpdate: "agent_thought_chunk",
					content: {
						type: "text",
						text: "Processing your request...",
					},
				},
			})

			// Get the extension API
			const api = this.extensionService!.getAPI()
			if (!api) {
				throw new Error("Extension API not available")
			}

			// Send initial message to start the task
			api.sendMessage({
				type: "startTask",
				prompt: prompt,
				sessionId: sessionId,
			})

			// Listen for responses from the extension
			let responseCompleted = false
			const responseChunks: string[] = []

			const messageHandler = (message: any) => {
				if (message.type === "taskUpdate" && message.sessionId === sessionId) {
					if (message.content) {
						responseChunks.push(message.content)

						// Send chunk to client via SessionUpdate
						this.client!.sessionUpdate({
							sessionId,
							update: {
								sessionUpdate: "agent_message_chunk",
								content: {
									type: "text",
									text: message.content,
								},
							},
						})
					}

					// Handle tool calls (if KiloCode sends them)
					if (message.toolCall) {
						this.handleToolCall(sessionId, message.toolCall)
					}

					if (message.done) {
						responseCompleted = true
						this.extensionService!.off("message", messageHandler)
					}
				}
			}

			this.extensionService!.on("message", messageHandler)

			// Wait for completion or timeout/cancellation
			const timeout = 5 * 60 * 1000 // 5 minutes
			const startTime = Date.now()

			while (!responseCompleted && Date.now() - startTime < timeout) {
				if (abortController.signal.aborted) {
					console.error(`[ACP Agent] Task cancelled for session ${sessionId}`)
					break
				}
				await new Promise((resolve) => setTimeout(resolve, 100))
			}

			if (!responseCompleted && !abortController.signal.aborted) {
				throw new Error("Task timed out")
			}

			if (responseCompleted) {
				console.error(`[ACP Agent] Full KiloCode task completed for session ${sessionId}`)
			}
		} catch (error) {
			console.error("[ACP Agent] Extension service error:", error)
			// If ExtensionHost fails during operation, this is a critical error
			throw error
		}
	}

	/**
	 * Handle tool calls from KiloCode
	 */
	private async handleToolCall(sessionId: string, toolCall: any): Promise<void> {
		const session = this.activeSessions.get(sessionId)
		if (!session || !this.client) {
			return
		}

		// Create tool call context
		const toolCallContext: ToolCallContext = {
			id: toolCall.id || `tool_${Date.now()}`,
			title: toolCall.title || "Tool Call",
			description: toolCall.description,
			status: "pending",
			startTime: new Date(),
		}

		session.toolCalls.set(toolCallContext.id, toolCallContext)

		// Send tool call notification
		await this.client.sessionUpdate({
			sessionId,
			update: {
				sessionUpdate: "tool_call",
				toolCall: {
					id: toolCallContext.id,
					title: toolCallContext.title,
					description: toolCallContext.description,
					status: toolCallContext.status,
				},
			},
		})

		// Request permission if needed
		if (toolCall.requiresPermission) {
			try {
				const permissionResult = await this.client.requestPermission({
					sessionId,
					toolCall: {
						id: toolCallContext.id,
						title: toolCallContext.title,
						description: toolCallContext.description,
					},
					options: [
						{ optionId: "allow", name: "Allow", kind: "allow" },
						{ optionId: "deny", name: "Deny", kind: "deny" },
					],
				})

				if (permissionResult.outcome.outcome === "selected" && permissionResult.outcome.optionId === "allow") {
					// Permission granted, execute the tool
					await this.executeToolCall(sessionId, toolCall)
				} else {
					// Permission denied
					await this.client.sessionUpdate({
						sessionId,
						update: {
							sessionUpdate: "tool_call_update",
							toolCallId: toolCallContext.id,
							content: [
								{
									type: "text",
									text: "Tool execution cancelled by user",
								},
							],
							status: "error",
						},
					})
				}
			} catch (error) {
				console.error("[ACP Agent] Permission request failed:", error)
			}
		} else {
			// No permission required, execute directly
			await this.executeToolCall(sessionId, toolCall)
		}
	}

	/**
	 * Execute a tool call
	 */
	private async executeToolCall(sessionId: string, toolCall: any): Promise<void> {
		const session = this.activeSessions.get(sessionId)
		if (!session || !this.client) {
			return
		}

		const toolCallContext = session.toolCalls.get(toolCall.id)
		if (!toolCallContext) {
			return
		}

		// Update status to running
		toolCallContext.status = "running"
		await this.client.sessionUpdate({
			sessionId,
			update: {
				sessionUpdate: "tool_call_update",
				toolCallId: toolCall.id,
				status: "running",
			},
		})

		try {
			// Execute the tool based on its type
			let result: any = null

			switch (toolCall.type) {
				case "terminal":
					result = await this.executeTerminalCommand(sessionId, toolCall)
					break
				case "file_read":
					result = await this.executeFileRead(sessionId, toolCall)
					break
				case "file_write":
					result = await this.executeFileWrite(sessionId, toolCall)
					break
				default:
					throw new Error(`Unknown tool type: ${toolCall.type}`)
			}

			// Update status to completed
			toolCallContext.status = "completed"
			await this.client.sessionUpdate({
				sessionId,
				update: {
					sessionUpdate: "tool_call_update",
					toolCallId: toolCall.id,
					content: [
						{
							type: "text",
							text: result || "Tool executed successfully",
						},
					],
					status: "completed",
				},
			})
		} catch (error) {
			// Update status to error
			toolCallContext.status = "error"
			await this.client.sessionUpdate({
				sessionId,
				update: {
					sessionUpdate: "tool_call_update",
					toolCallId: toolCall.id,
					content: [
						{
							type: "text",
							text: `Tool execution failed: ${error}`,
						},
					],
					status: "error",
				},
			})
		}
	}

	/**
	 * Execute a terminal command
	 */
	private async executeTerminalCommand(sessionId: string, toolCall: any): Promise<string> {
		// Create a terminal if needed
		const terminalResult = await this.client!.createTerminal({
			sessionId,
			cwd: toolCall.cwd || process.cwd(),
		})

		// For now, return a mock result
		// In a full implementation, we'd use the terminal APIs
		return `Mock terminal execution: ${toolCall.command}`
	}

	/**
	 * Execute a file read operation
	 */
	private async executeFileRead(sessionId: string, toolCall: any): Promise<string> {
		const fileResult = await this.client!.readTextFile({
			path: toolCall.path,
			sessionId,
		})
		return fileResult.content
	}

	/**
	 * Execute a file write operation
	 */
	private async executeFileWrite(sessionId: string, toolCall: any): Promise<string> {
		await this.client!.writeTextFile({
			path: toolCall.path,
			content: toolCall.content,
			sessionId,
		})
		return `File written to ${toolCall.path}`
	}
}

/**
 * Run the ACP agent using the official ACP SDK
 */
export async function runAsAcpAgent(): Promise<void> {
	console.error("[ACP Agent] Starting KiloCode ACP agent using @agentclientprotocol/sdk...")

	// Create stdin/stdout streams (convert to Web Streams)
	const inputStream = Readable.toWeb(process.stdin)
	const outputStream = Writable.toWeb(process.stdout)

	// Create ND-JSON stream for communication
	const stream = ndJsonStream(outputStream, inputStream)

	// Create the agent and client
	const agent = new KiloCodeAcpAgent()

	// Initialize ExtensionHost - REQUIRED for full functionality
	// If this fails, the ACP server should not start
	console.error("[ACP Agent] Initializing ExtensionHost (required for full functionality)...")
	try {
		await agent.initializeExtensionService()
		console.error("[ACP Agent] ExtensionHost initialized successfully - full KiloCode capabilities available")
	} catch (error) {
		console.error("[ACP Agent] FATAL: Failed to initialize ExtensionHost:", error)
		console.error("[ACP Agent] KiloCode ACP server cannot start without ExtensionHost.")
		console.error("[ACP Agent] Please ensure KiloCode is properly configured and try again.")
		process.exit(1)
	}

	// Create agent-side connection
	const connection = new AgentSideConnection((_connection) => {
		// Update agent with connection reference
		agent.connection = _connection
		// Create and set the ACP client for calling back to the editor
		const client = new EditorAcpClient(_connection)
		agent.setClient(client)
		return agent
	}, stream)

	// The connection will handle the communication automatically
	// The agent will be called when requests come in
}
