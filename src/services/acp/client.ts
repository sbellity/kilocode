/**
 * ACP Client Interface Implementation
 *
 * Implements the Client interface for calling back to ACP-compatible editors (like Zed)
 * for file operations, permissions, terminals, and session updates.
 */

import type { AgentSideConnection } from "@agentclientprotocol/sdk"
import type * as schema from "./schema.js"

export interface AcpClient {
	// File operations
	readTextFile(params: schema.ReadTextFileRequest): Promise<schema.ReadTextFileResponse>
	writeTextFile(params: schema.WriteTextFileRequest): Promise<schema.WriteTextFileResponse>

	// Permission requests
	requestPermission(params: schema.RequestPermissionRequest): Promise<schema.RequestPermissionResponse>

	// Terminal operations
	createTerminal(params: schema.CreateTerminalRequest): Promise<schema.CreateTerminalResponse>
	terminalOutput(params: schema.TerminalOutputRequest): Promise<schema.TerminalOutputResponse>
	releaseTerminal(params: schema.ReleaseTerminalRequest): Promise<schema.ReleaseTerminalResponse>
	waitForTerminalExit(params: schema.WaitForTerminalExitRequest): Promise<schema.WaitForTerminalExitResponse>

	// Session updates (notifications)
	sessionUpdate(params: schema.SessionUpdate): Promise<void>
}

export class EditorAcpClient implements AcpClient {
	constructor(private connection: AgentSideConnection) {}

	async readTextFile(params: schema.ReadTextFileRequest): Promise<schema.ReadTextFileResponse> {
		return await this.connection.readTextFile(params)
	}

	async writeTextFile(params: schema.WriteTextFileRequest): Promise<schema.WriteTextFileResponse> {
		return await this.connection.writeTextFile(params)
	}

	async requestPermission(params: schema.RequestPermissionRequest): Promise<schema.RequestPermissionResponse> {
		return await this.connection.requestPermission(params)
	}

	async createTerminal(params: schema.CreateTerminalRequest): Promise<schema.CreateTerminalResponse> {
		return await this.connection.createTerminal(params)
	}

	async terminalOutput(params: schema.TerminalOutputRequest): Promise<schema.TerminalOutputResponse> {
		return await this.connection.terminalOutput(params)
	}

	async releaseTerminal(params: schema.ReleaseTerminalRequest): Promise<schema.ReleaseTerminalResponse> {
		return await this.connection.releaseTerminal(params)
	}

	async waitForTerminalExit(params: schema.WaitForTerminalExitRequest): Promise<schema.WaitForTerminalExitResponse> {
		return await this.connection.waitForTerminalExit(params)
	}

	async sessionUpdate(params: schema.SessionUpdate): Promise<void> {
		return await this.connection.sessionUpdate(params)
	}
}
