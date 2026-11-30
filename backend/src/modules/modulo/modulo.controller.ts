import { NextFunction, Request, Response } from "express"
import { ModuleService } from "../../services/modulo.service"
import { uploadModuleAssetToAzure } from "../../services/storage.service"

const moduleService = new ModuleService()

export async function uploadModuleAssetController(req: Request, res: Response, next: NextFunction) {
    try {
        const file = req.file as Express.Multer.File;
        const moduleTitle = typeof req.body?.moduleTitle === "string" ? req.body.moduleTitle : "module";
        const result = await uploadModuleAssetToAzure(file, moduleTitle);
        return res.status(201).json(result);
    } catch (error) {
        next(error);
    }
}

export async function getAllModulesByCourseId(req : Request, res: Response, next : NextFunction){
    try{
        const { courseId } = req.params as { courseId : string };
        const response = await moduleService.getAllModulesByCourseId(courseId)
        return res.status(200).json(response)
    } catch(error){
        next(error)
    }
}

export async function getAllModulesContentByTypeAndCourseId(req : Request, res : Response, next : NextFunction){
    try{
        const { courseId , type } = req.query as {courseId : string, type : "READING" | "VIDEO" | "IMAGE" | "AUDIO"}
        const response = await moduleService.getAllModulesContentByTypeAndCourseId(courseId,type)
        return res.status(200).json(response)
    } catch (error){
        next(error)
    }
}

export async function getModuleByTitle(req : Request, res : Response, next : NextFunction){
    try{
        const { courseId , title } = req.query as {courseId : string, title : string} //Use req.query for GET methods
        const response = await moduleService.getModuleByTitle(courseId, title)
        return res.status(200).json(response)
    } catch (error){
        next(error)
    }
}

export async function getModuleById(req : Request, res : Response, next : NextFunction){
    try{
        const { moduleId } = req.params as { moduleId : string }
        const response = await moduleService.getModuleById(moduleId)
        return res.status(200).json(response)
    } catch (error){
        next(error)
    }
}

export async function createFullModule(req : Request, res : Response, next : NextFunction){
    try{
        const response = await moduleService.createFullModule(req.body)
        return res.status(201).json(response)
    } catch(error : any){
        next(error)
    }
}

