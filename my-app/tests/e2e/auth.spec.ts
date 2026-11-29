import { expect, test, type Page } from "@playwright/test";
import bcrypt from 'bcrypt';
import { closeDatabase, connectDatabase, query } from "../../db/db";