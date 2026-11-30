import { Request, Response, NextFunction } from "express";
import { QuizAttemptService } from "../../services/quizAttempt.service";

const quizAttemptService = new QuizAttemptService()

export async function createQuizAttemptController(req: Request, res: Response, next : NextFunction) {
    try{
        // R3: Always derive profileId from the verified JWT token, never trusting request body
        const authenticatedUserId = (req as any).user?.id;
        const quizAttempt = await quizAttemptService.createQuizAttempt({
            ...req.body,
            profileId: authenticatedUserId,
        })
        return res.status(201).json(quizAttempt)
    }catch(error: any ){
        next(error)
    }
}

export async function getAllAttemptsOfQuizByUserController(req: Request, res : Response, next : NextFunction) {
    try{
        const {profileId, quizId} = req.query as {profileId : string, quizId : string}
        const response = await quizAttemptService.getAllAttemptsOfQuizByUser(profileId,quizId)
        return res.status(200).json(response)
    }catch(error: any){
        next(error)
    }
}

export async function getAttemptsByProfileController(req: Request, res : Response, next : NextFunction) {
    try{    
        const {profileId} = req.params as {profileId : string}
        const response = await quizAttemptService.getAttemptsByProfile(profileId)
        return res.status(200).json(response)
    }catch(error){
        next(error)
    }
}

export async function getAttemptsByQuizIdController(req: Request, res : Response, next : NextFunction) {
    try{
        const {quizId} = req.params as {quizId : string}
        const response = await quizAttemptService.getAttemptsByQuizId(quizId)
        return res.status(200).json(response)
    }catch(error : any){
        next(error)
    }
}