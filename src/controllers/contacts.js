import createHttpError from 'http-errors';
import { uploadImage } from '../utils/cloudinaryService.js';
import { removeTemporaryUpload } from '../middlewares/uploadMiddleware.js';
import {
  getAllContacts,
  getContactById,
  createContact,
  updateContact,
  deleteContact,
} from '../services/contacts.js';

export const getContactsController = async (req, res) => {
  const userId = req.user._id;
  const contacts = await getAllContacts(req.query, userId);

  res.status(200).json({
    status: 200,
    message: 'Successfully found contacts!',
    data: contacts,
  });
};

export const getContactByIdController = async (req, res) => {
  const { contactId } = req.params;
  const userId = req.user._id;
  const contact = await getContactById(contactId, userId);

  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  res.status(200).json({
    status: 200,
    message: `Successfully found contact with id ${contactId}!`,
    data: contact,
  });
};

export const createContactController = async (req, res) => {
  const userId = req.user._id;
  let photoUrl = null;

  if (req.file) {
    try {
      photoUrl = await uploadImage(req.file);
    } catch {
      throw createHttpError(500, 'Failed to upload photo');
    }
  }

  const contact = await createContact({ ...req.body, userId, photo: photoUrl });

  res.status(201).json({
    status: 201,
    message: 'Successfully created a contact!',
    data: contact,
  });
};

export const patchContactController = async (req, res) => {
  const { contactId } = req.params;
  const userId = req.user._id;
  let photoUrl = null;

  if (req.file) {
    try {
      if (!await getContactById(contactId, userId)) throw createHttpError(404, 'Contact not found');
      photoUrl = await uploadImage(req.file);
    } finally { await removeTemporaryUpload(req.file); }
  }

  const result = await updateContact(
    contactId,
    { ...req.body, ...(photoUrl && { photo: photoUrl }) },
    userId
  );

  if (!result) {
    throw createHttpError(404, 'Contact not found');
  }

  res.json({
    status: 200,
    message: 'Successfully patched a contact!',
    data: result,
  });
};

export const deleteContactController = async (req, res) => {
  const { contactId } = req.params;
  const userId = req.user._id;
  const contact = await deleteContact(contactId, userId);

  if (!contact) {
    throw createHttpError(404, 'Contact not found');
  }

  res.status(204).send();
};
