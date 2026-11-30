import { prisma } from "../config/prisma";
import { SimulationAttemptCreateDTO, SimulationAttemptResponseDTO, SimulationAttemptProgress } from "../modules/simulationAttempt/simuAttempt.types";
import { ScoringService } from "./scoring.service";
import { OpenAIService } from "./openai.service";

export class NotFoundError extends Error {
  statusCode: number

  constructor(message: string) {
    super(message)
    this.name = "NotFoundError"
    this.statusCode = 404
  }
}

export class NotCompletedError extends Error {
  statusCode: number

  constructor(message: string) {
    super(message)
    this.name = "NotCompletedError"
    this.statusCode = 400
  }
}

export class ForbiddenError extends Error {
  statusCode: number

  constructor(message: string) {
    super(message)
    this.name = "ForbiddenError"
    this.statusCode = 403
  }
}

export class ConflictError extends Error {
  statusCode: number

  constructor(message: string) {
    super(message)
    this.name = "ConflictError"
    this.statusCode = 409
  }
}

function isAttemptAlreadySubmitted(events: unknown): boolean {
  return Array.isArray(events) && events.some((e: any) => e?.type === "SUBMIT");
}

export class SimulationAttemptService{

    async getAllAttemptsByProfile(profileId : string) : Promise<SimulationAttemptResponseDTO[]>{
        const existProfile = await prisma.profile.findUnique({where : {id : profileId}})
        if(!existProfile){
            throw new NotFoundError("The profile with ID : " + profileId + " doesn't exist")   
        }

        const attempts = await prisma.simulationAttempt.findMany({
            where : {profileId : existProfile.id}
        })

        return attempts.map(attempt => ({
            id : attempt.id,
            simulationId : attempt.simulationId,
            profileId : attempt.profileId,
            score : attempt.score,
            passed : attempt.passed,
            createdAt : attempt.createdAt.toISOString()
        }))
    }

    async startAttempt(dto : SimulationAttemptCreateDTO) : Promise<SimulationAttemptResponseDTO>{
        const existSimulation = await prisma.simulation.findUnique({where : {id : dto.simulationId}}) //1. verify if the simulation already exists
        if(!existSimulation){
            throw new NotFoundError("The simulation with ID : " + dto.simulationId + " doesn't exist")   
        }

        const existProfile = await prisma.profile.findUnique({where : {id : dto.profileId}})
        if(!existProfile){
            throw new NotFoundError("The profile with ID : " + dto.profileId + " doesn't exist")   
        }

        const newAttempt = await prisma.simulationAttempt.create({
            data : {
                simulationId : dto.simulationId,
                profileId : dto.profileId,
                score: 0, //The score and passed are already defined by backend when you start a new Attempt, to prevent errors from frontend
                passed: false, 
            },
        })

        return {
            id : newAttempt.id,
            simulationId : newAttempt.simulationId,
            profileId : newAttempt.profileId,
            score : newAttempt.score,
            passed : newAttempt.passed,
            createdAt : newAttempt.createdAt.toISOString()
        }  
    }


    async saveProgress(
        attemptId : string,
        dto : SimulationAttemptProgress,
        authenticatedUserId?: string,
        userRole?: string
    ) : Promise<SimulationAttemptResponseDTO>{
        const exist = await prisma.simulationAttempt.findUnique({where : {id : attemptId}})
        if(!exist){
            throw new NotFoundError("The attempt with ID : " + attemptId + " doesn't exist")
        }

        // R3: Enforce attempt ownership
        const isPrivileged = userRole === "ADMIN" || userRole === "SUPERVISOR";
        if (authenticatedUserId && exist.profileId !== authenticatedUserId && !isPrivileged) {
            throw new ForbiddenError("Forbidden: you can only update your own simulation attempt");
        }

        // R2: Immutable once submitted
        if (isAttemptAlreadySubmitted(exist.events)) {
            throw new ConflictError("Simulation attempt has already been submitted and cannot be modified");
        }

        // R1: Never trust client-supplied score — persist validated events only
        const patchedAttempt = await prisma.simulationAttempt.update({
            where : {
                id : attemptId
            },
            data : {
                events: (dto.events ?? exist.events) as any,
            }
        })

        return {
            id : patchedAttempt.id,
            simulationId : patchedAttempt.simulationId,
            profileId : patchedAttempt.profileId,
            score : patchedAttempt.score,
            passed : patchedAttempt.passed,
            createdAt : patchedAttempt.createdAt.toISOString()
        }
    }

    async submitAttempt(
        attemptId : string,
        dto : SimulationAttemptProgress,
        authenticatedUserId?: string,
        userRole?: string
    ) : Promise<SimulationAttemptResponseDTO>{
        const exist = await prisma.simulationAttempt.findUnique({where : {id : attemptId}})
        if(!exist){
            throw new NotFoundError("The attempt with ID : " + attemptId + " doesn't exist")
        }

        // R3: Enforce attempt ownership
        const isPrivileged = userRole === "ADMIN" || userRole === "SUPERVISOR";
        if (authenticatedUserId && exist.profileId !== authenticatedUserId && !isPrivileged) {
            throw new ForbiddenError("Forbidden: you can only submit your own simulation attempt");
        }

        // R2: Prevent duplicate submissions (409 Conflict)
        if (isAttemptAlreadySubmitted(exist.events)) {
            throw new ConflictError("Simulation attempt has already been submitted");
        }

        const simulation = await prisma.simulation.findUnique({where : {id : exist.simulationId}})
        if(!simulation){
            throw new NotFoundError("The simulation with ID : " + exist.simulationId + " doesn't exist")
        }

        // R1: Always calculate score & riskScore server-side from validated events (never trust client score)
        const eventsToScore = Array.isArray(dto.events) ? dto.events : [];
        const openAiService = new OpenAIService();
        const scoringService = new ScoringService(openAiService);

        const config = simulation.configuration as any;
        const hotspots = config?.hotspots || [];
        const timeLimit = config?.timeLimitSeconds || config?.timeLimit || 120;

        // R4: Enforce server-side lower bound on elapsed time using attempt.createdAt
        const serverElapsedSeconds = Math.max(
            0,
            Math.round((Date.now() - exist.createdAt.getTime()) / 1000)
        );
        const authoritativeTimeTaken = Math.max(
            dto.timeTakenSeconds ?? 0,
            serverElapsedSeconds
        );

        const result = await scoringService.calculateScore(
            hotspots,
            eventsToScore,
            timeLimit,
            authoritativeTimeTaken,
            config?.simulationType
        );

        const riskScore = result.riskScore;
        const feedback = result.feedback;
        const scoreToSave = hotspots.length > 0 ? (result.foundHotspots.length / hotspots.length) * 100 : 100;
        // R1: A worker cannot pass a simulation with hotspots by submitting zero identified hazards
        const finalPassed =
            hotspots.length > 0
                ? result.foundHotspots.length > 0 && riskScore >= simulation.passingScore
                : riskScore >= simulation.passingScore;

        const submitedAttempt = await prisma.simulationAttempt.update({
            where : {
                id : attemptId
            },
            data : {
                score : scoreToSave,
                passed: finalPassed,
                events: [
                    ...(eventsToScore as any[]),
                    {
                        type: "SUBMIT",
                        timestamp: Date.now(),
                        timeTakenSeconds: authoritativeTimeTaken
                    }
                ] as any,
                riskScore: riskScore
            }
        })

        return {
            id : submitedAttempt.id,
            simulationId : submitedAttempt.simulationId,
            profileId : submitedAttempt.profileId,
            score : submitedAttempt.score,
            passed : submitedAttempt.passed,
            createdAt : submitedAttempt.createdAt.toISOString(),
            riskScore: riskScore,
            feedback: feedback
        }
    }
}